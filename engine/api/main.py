"""HTTP layer of the analysis engine.

Deliberately thin: each route only translates HTTP <-> the `pybi` library.
Every request carries the file it works on. The engine only remembers what
it computed lately (files read, columns described), to answer the same
question faster: nothing is lost when it restarts.
"""

import base64
import hashlib
import io
import json

import pandas as pd
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, HTTPException, Response, UploadFile

from pybi.charts import dashboard_data
from pybi.forecast import forecast
from pybi.io import read_table
from pybi.ml import predict, train
from pybi.profiling import bar_rows, column_summary, find_issues, profile, profile_column, table_preview
from pybi.steps import SOURCE, apply_steps, run_pipeline, step_changes
from pybi.suggest import suggest_widgets

app = FastAPI(title="PyBI Studio engine")


@app.get("/health")
def health() -> dict:
    """Let the web app check that the engine is running."""
    return {"status": "ok"}


_files: dict = {}  # see `read_file`


def read_file(data: bytes, filename: str, options: dict) -> tuple[pd.DataFrame, dict]:
    """`read_table`, remembered: every change on the canvas sends the same file again, and reading an Excel file is slow."""
    key = (hashlib.md5(data).hexdigest(), filename.rsplit(".", 1)[-1].lower(), json.dumps(options, sort_keys=True))
    read = _files.get(key)  # once, into a local: another request (routes run in threads) may empty the cache meanwhile
    if read is None:
        # ponytail: forget them all when full; a size-aware cache if the engine serves big files.
        if len(_files) >= 20:
            _files.clear()
        read = _files[key] = read_table(data, filename, options)
    df, used = read
    return df.copy(), dict(used)  # copies: the steps must not change what is remembered


async def read_input(
    file: UploadFile, options: str = Form("{}"), steps: str = Form("[]"),
    others: list[UploadFile] = File([]), others_meta: str = Form("[]"),
) -> dict:
    """Read what every route receives: the file, how to read it, its steps.

    `others` are the extra files that "merge" steps combine with, and
    `others_meta` one description per file, in the same order:
    {key, name, options, steps}. Each is read and prepared with its own steps.
    They come in dependency order, so one can itself merge with an earlier one.

    Returns {df, options, steps, sources}. A file that cannot be read becomes a
    422 response whose message can be shown to the user.
    """
    try:
        sources: dict = {}
        for upload, meta in zip(others, json.loads(others_meta)):
            other, _ = read_file(await upload.read(), upload.filename or "", meta.get("options") or {})
            other, _ = apply_steps(other, meta.get("steps") or [], sources)
            sources[meta["key"]] = (other, meta.get("name") or "the other data")
        df, used_options = read_file(await file.read(), file.filename or "", json.loads(options))
    except ValueError as error:
        # 422 = "we understood the request but the file or the recipe is the problem".
        raise HTTPException(status_code=422, detail=str(error)) from error
    return {"df": df, "options": used_options, "steps": json.loads(steps), "sources": sources}


def load(received: dict = Depends(read_input)) -> tuple[pd.DataFrame, dict, list[dict]]:
    """Apply the steps to the file: the start of most routes.

    Returns (prepared table, import options used, step log). A step that
    cannot run becomes a 422 response with its explanation.
    """
    try:
        df, log = apply_steps(received["df"], received["steps"], received["sources"])
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return df, received["options"], log


Loaded = Annotated[tuple[pd.DataFrame, dict, list[dict]], Depends(load)]


@app.post("/profile")
def profile_file(loaded: Loaded) -> dict:
    """Return the quality report, column roles and a preview of the prepared data.

    `options` is a JSON object of import overrides (see `read_table`) and
    `steps` a JSON list of preparation steps (see `pybi.steps`). The options
    actually used and a log of what each step did are returned too.
    """
    df, used_options, log = loaded
    return {"options": used_options, "stepLog": log, **profile(df)}


def issues_of(df: pd.DataFrame) -> list[dict]:
    """The quality problems of a table, each with its fixes: the same as in its quality report."""
    return find_issues(df, [profile_column(df[name]) for name in df.columns])


@app.post("/pipeline")
def pipeline_route(received: Annotated[dict, Depends(read_input)], preview: bool = Form(False), tables: bool = Form(False)) -> dict:
    """Run a pipeline that may branch and say, for every step, whether it worked (see `run_pipeline`).

    Unlike the other routes, a failing step is not an error here: it is part
    of the answer, so the interface can show it in red and keep the rest.

    Returns {source: {rows, columns}, steps: [...], preview}. Each successful
    step also carries its `columns`. With `preview`, the answer describes what
    goes in and out of the last step of the list (of the file when there are
    no steps): {input, output, issues}, see `table_preview`. With `tables`, the
    source and every successful step also carry `table`: their first rows, so
    the interface can show what flows between nodes without asking again,
    and `issues`: their quality problems with one-click fixes (see `find_issues`).
    """
    df, step_list = received["df"], received["steps"]
    produced, results = run_pipeline(df, step_list, received["sources"])
    for result in results:
        if result["id"] in produced:
            result["columns"] = column_summary(produced[result["id"]])
            if tables:
                result["table"], result["issues"] = table_preview(produced[result["id"]]), issues_of(produced[result["id"]])
    answer = {"source": {"rows": len(df), "columns": column_summary(df)}, "steps": results, "preview": None}
    if tables:
        answer["source"]["table"], answer["source"]["issues"] = table_preview(df), issues_of(df)
    if preview:
        last = step_list[-1] if step_list else None
        before = produced.get((last.get("inputs") or [SOURCE])[0]) if last else None
        after = produced.get(last["id"] if last else SOURCE)
        answer["preview"] = {
            "input": None if before is None else table_preview(before),
            "output": None if after is None else table_preview(after),
            # The same issues and one-click fixes as the quality report, for the data coming out.
            "issues": [] if after is None else issues_of(after),
        }
    return answer


@app.post("/rows")
def rows_route(loaded: Loaded, column: str = Form(...), label: str | None = Form(None), outliers: bool = Form(False)) -> dict:
    """The rows behind one bar of a column's chart in the quality report (`label`), or behind its outliers (see `bar_rows`)."""
    df, _, _ = loaded
    if column not in df.columns:
        raise HTTPException(status_code=422, detail=f'This data has no column "{column}".')
    try:
        return table_preview(df[bar_rows(df[column], label, outliers)])
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.post("/changes")
def changes_route(received: Annotated[dict, Depends(read_input)]) -> dict:
    """The rows the last step of the list removed and edited (see `step_changes`)."""
    steps = received["steps"]
    if not steps:
        raise HTTPException(status_code=422, detail="The file is not a step: it changes nothing.")
    try:
        before, _ = apply_steps(received["df"], steps[:-1], received["sources"])
        return step_changes(before, steps[-1], received["sources"])
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.post("/export")
def export_file(loaded: Loaded, format: str = Form("csv")) -> Response:
    """Return the prepared data as a CSV or Excel file."""
    df, _, _ = loaded
    if format == "xlsx":
        buffer = io.BytesIO()
        df.to_excel(buffer, index=False)
        return Response(buffer.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    # utf-8-sig: the invisible marker that makes Excel read accents correctly.
    return Response(df.to_csv(index=False).encode("utf-8-sig"), media_type="text/csv")


@app.post("/dashboard-data")
def dashboard_data_route(loaded: Loaded, widgets: str = Form("[]"), filters: str = Form("[]")) -> dict:
    """Return the numbers every widget of a dashboard needs, in one call (see `pybi.charts`)."""
    df, _, _ = loaded
    return dashboard_data(df, json.loads(widgets), json.loads(filters))


@app.post("/suggest")
def suggest_route(loaded: Loaded) -> dict:
    """Propose the widgets of a first dashboard for this data (see `pybi.suggest`)."""
    df, _, _ = loaded
    return {"widgets": suggest_widgets(df)}


@app.post("/ml/train")
def train_route(loaded: Loaded, target: str = Form(...), features: str = Form("null"), algorithm: str = Form("auto"),
                test_size: float = Form(0.2), folds: int = Form(3), seed: int = Form(0)) -> dict:
    """Train a model predicting `target`, with one kind of model or the best of all (see `pybi.ml.train`).

    Returns the report plus the trained model as base64 text under "model":
    the engine keeps nothing, so the caller stores the model and sends it
    back to /ml/predict.
    """
    df, _, _ = loaded
    try:
        report, model_file = train(df, target, json.loads(features), algorithm, test_size, folds, seed)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return {**report, "model": base64.b64encode(model_file).decode()}


@app.post("/ml/predict")
async def predict_route(model: UploadFile, inputs: str = Form("{}")) -> dict:
    """Predict one case with a stored model (the what-if simulator)."""
    return predict(await model.read(), json.loads(inputs))


@app.post("/forecast")
def forecast_route(loaded: Loaded, date: str = Form(...), value: str = Form(...), agg: str = Form("auto"), horizon: int | None = Form(None)) -> dict:
    """Forecast the next periods of a measure (see `pybi.forecast.forecast`)."""
    df, _, _ = loaded
    try:
        return forecast(df, date, value, agg, horizon)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
