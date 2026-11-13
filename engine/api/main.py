"""HTTP layer of the analysis engine.

Deliberately thin: each route only translates HTTP <-> the `pybi` library.
The engine is stateless: every request carries the file it works on, and
nothing is kept between requests.
"""

import json

from fastapi import FastAPI, Form, HTTPException, UploadFile

from pybi.io import read_table
from pybi.profiling import profile

app = FastAPI(title="PyBI Studio engine")


@app.get("/health")
def health() -> dict:
    """Let the web app check that the engine is running."""
    return {"status": "ok"}


@app.post("/profile")
async def profile_file(file: UploadFile, options: str = Form("{}")) -> dict:
    """Read a file and return its quality report, column roles and a preview.

    `options` is a JSON object of import overrides (see `read_table`). The
    options actually used are returned so the caller can store them.
    """
    try:
        df, used_options = read_table(await file.read(), file.filename or "", json.loads(options))
    except ValueError as error:
        # 422 = "we understood the request but the file itself is the problem".
        raise HTTPException(status_code=422, detail=str(error)) from error
    return {"options": used_options, **profile(df)}
