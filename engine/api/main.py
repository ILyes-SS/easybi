"""HTTP layer of the analysis engine.

Deliberately thin: each route only translates HTTP <-> the `pybi` library.
The engine is stateless: every request carries the file it works on, and
nothing is kept between requests.
"""

import base64
import io
import json

import pandas as pd
from fastapi import FastAPI, Form, HTTPException, Response, UploadFile

from pybi.charts import dashboard_data
from pybi.forecast import forecast
from pybi.io import read_table
from pybi.ml import predict, train
from pybi.profiling import column_summary, find_issues, profile, profile_column, table_preview
from pybi.steps import SOURCE, apply_steps, run_pipeline
from pybi.suggest import suggest_widgets

app = FastAPI(title="PyBI Studio engine")


@app.get("/health")
def health() -> dict:
    """Let the web app check that the engine is running."""
    return {"status": "ok"}


async def load(file: UploadFile, options: str, steps: str) -> tuple[pd.DataFrame, dict, list[dict]]:
    """Read the uploaded file and apply the recipe: the start of every route.

    Returns (prepared table, import options used, step log). File and recipe
    problems become a 422 response whose message can be shown to the user.
    """
    try:
        df, used_options = read_table(await file.read(), file.filename or "", json.loads(options))
        df, log = apply_steps(df, json.loads(steps))
    except ValueError as error:
        # 422 = "we understood the request but the file or the recipe is the problem".
        raise HTTPException(status_code=422, detail=str(error)) from error
    return df, used_options, log


@app.post("/profile")
async def profile_file(file: UploadFile, options: str = Form("{}"), steps: str = Form("[]")) -> dict:
    """Return the quality report, column roles and a preview of the prepared data.

    `options` is a JSON object of import overrides (see `read_table`) and
    `steps` a JSON list of preparation steps (see `pybi.steps`). The options
    actually used and a log of what each step did are returned too.
    """
    df, used_options, log = await load(file, options, steps)
    return {"options": used_options, "stepLog": log, **profile(df)}


@app.post("/pipeline")
async def pipeline_route(file: UploadFile, options: str = Form("{}"), steps: str = Form("[]"), preview: bool = Form(False)) -> dict:
    """Run a pipeline that may branch and say, for every step, whether it worked (see `run_pipeline`).

    Unlike the other routes, a failing step is not an error here: it is part
    of the answer, so the interface can show it in red and keep the rest.

    Returns {source: {rows, columns}, steps: [...], preview}. Each successful
    step also carries its `columns`. With `preview`, the answer describes what
    goes in and out of the last step of the list (of the file when there are
    no steps): {input, output, issues}, see `table_preview`.
    """
    try:
        df, _ = read_table(await file.read(), file.filename or "", json.loads(options))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    step_list = json.loads(steps)
    tables, results = run_pipeline(df, step_list)
    for result in results:
        if result["id"] in tables:
            result["columns"] = column_summary(tables[result["id"]])
    answer = {"source": {"rows": len(df), "columns": column_summary(df)}, "steps": results, "preview": None}
    if preview:
        last = step_list[-1] if step_list else None
        before = tables.get((last.get("inputs") or [SOURCE])[0]) if last else None
        after = tables.get(last["id"] if last else SOURCE)
        answer["preview"] = {
            "input": None if before is None else table_preview(before),
            "output": None if after is None else table_preview(after),
            # The same issues and one-click fixes as the quality report, for the data coming out.
            "issues": [] if after is None else find_issues(after, [profile_column(after[name]) for name in after.columns]),
        }
    return answer


@app.post("/export")
async def export_file(
    file: UploadFile, options: str = Form("{}"), steps: str = Form("[]"), format: str = Form("csv")
) -> Response:
    """Return the prepared data as a CSV or Excel file."""
    df, _, _ = await load(file, options, steps)
    if format == "xlsx":
        buffer = io.BytesIO()
        df.to_excel(buffer, index=False)
        return Response(buffer.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    # utf-8-sig: the invisible marker that makes Excel read accents correctly.
    return Response(df.to_csv(index=False).encode("utf-8-sig"), media_type="text/csv")


@app.post("/dashboard-data")
async def dashboard_data_route(
    file: UploadFile, options: str = Form("{}"), steps: str = Form("[]"), widgets: str = Form("[]"), filters: str = Form("[]")
) -> dict:
    """Return the numbers every widget of a dashboard needs, in one call (see `pybi.charts`)."""
    df, _, _ = await load(file, options, steps)
    return dashboard_data(df, json.loads(widgets), json.loads(filters))


@app.post("/suggest")
async def suggest_route(file: UploadFile, options: str = Form("{}"), steps: str = Form("[]")) -> dict:
    """Propose the widgets of a first dashboard for this data (see `pybi.suggest`)."""
    df, _, _ = await load(file, options, steps)
    return {"widgets": suggest_widgets(df)}


@app.post("/ml/train")
async def train_route(
    file: UploadFile, options: str = Form("{}"), steps: str = Form("[]"), target: str = Form(...), features: str = Form("null")
) -> dict:
    """Train a model predicting `target` (see `pybi.ml.train`).

    Returns the report plus the trained model as base64 text under "model":
    the engine keeps nothing, so the caller stores the model and sends it
    back to /ml/predict.
    """
    df, _, _ = await load(file, options, steps)
    try:
        report, model_file = train(df, target, json.loads(features))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return {**report, "model": base64.b64encode(model_file).decode()}


@app.post("/ml/predict")
async def predict_route(model: UploadFile, inputs: str = Form("{}")) -> dict:
    """Predict one case with a stored model (the what-if simulator)."""
    return predict(await model.read(), json.loads(inputs))


@app.post("/forecast")
async def forecast_route(
    file: UploadFile, options: str = Form("{}"), steps: str = Form("[]"),
    date: str = Form(...), value: str = Form(...), agg: str = Form("auto"), horizon: int | None = Form(None),
) -> dict:
    """Forecast the next periods of a measure (see `pybi.forecast.forecast`)."""
    df, _, _ = await load(file, options, steps)
    try:
        return forecast(df, date, value, agg, horizon)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
