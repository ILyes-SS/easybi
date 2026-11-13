"""Preparation steps: every one-click fix proposed on the sample datasets must work."""

import io
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.main import app
from pybi.io import read_table
from pybi.profiling import profile
from pybi.steps import apply_steps

DATASETS = Path(__file__).parents[2] / "datasets"
SAMPLES = ["sales.csv", "students.xlsx", "sensors.json"]


def read(filename: str) -> pd.DataFrame:
    return read_table((DATASETS / filename).read_bytes(), filename)[0]


@pytest.mark.parametrize("filename", SAMPLES)
def test_recommended_fixes_clean_the_dataset(filename):
    """Applying the first fix of each issue, like a user clicking down the list."""
    df, steps = read(filename), []
    for _ in range(30):  # each round fixes one issue; 30 is far more than needed
        issues = profile(apply_steps(df, steps)[0])["issues"]
        # Capping can leave milder outliers behind once the spread shrinks; that is expected.
        todo = [issue for issue in issues if issue["kind"] != "outliers" or not any(
            step["type"] == "handle_outliers" and step["params"]["column"] == issue["column"] for step in steps)]
        if not todo:
            break
        steps.append({"id": str(len(steps)), "inputs": [], **todo[0]["fixes"][0]["step"]})
    prepared, log = apply_steps(df, steps)
    assert not todo and len(log) == len(steps)
    assert prepared.duplicated().sum() == 0 and prepared.isna().sum().sum() == 0


@pytest.mark.parametrize("filename", SAMPLES)
def test_every_proposed_fix_runs(filename):
    df = read(filename)
    for issue in profile(df)["issues"]:
        for proposed in issue["fixes"]:
            fixed, log = apply_steps(df, [proposed["step"]])
            assert log[0]["label"] and len(fixed) <= len(df)


def test_step_effects():
    df = pd.DataFrame({"a": [1.0, 2.0, None, 3.0, 1000.0], "b": ["x", None, "x", "y", "y"]})
    steps = [
        {"type": "fill_missing", "params": {"column": "a", "method": "median"}},
        {"type": "fill_missing", "params": {"column": "b", "method": "constant", "value": "Unknown"}},
        {"type": "handle_outliers", "params": {"column": "a", "method": "remove"}},
    ]
    result, log = apply_steps(df, steps)
    assert result["a"].tolist() == [1.0, 2.0, 2.5, 3.0] and result["b"].tolist() == ["x", "Unknown", "x", "y"]
    assert [entry["rowsAfter"] for entry in log] == [5, 5, 4]
    assert len(df) == 5 and df["a"].isna().sum() == 1  # the original table is never modified


def test_bad_steps_give_clear_errors():
    df = pd.DataFrame({"a": [1, 2]})
    for step, message in [
        ({"type": "explode"}, "unknown type"),
        ({"type": "drop_column", "params": {"column": "zzz"}}, 'needs the column "zzz"'),
        ({"type": "fill_missing", "params": {"column": "a"}}, "not configured correctly"),
        ({"type": "fill_missing", "params": {"column": "a", "method": "magic"}}, "not a known way"),
    ]:
        with pytest.raises(ValueError, match=message):
            apply_steps(df, [step])


def test_api_profile_with_steps_and_export():
    client = TestClient(app)
    content = (DATASETS / "sales.csv").read_bytes()
    steps = '[{"id": "s1", "type": "drop_duplicates", "params": {}, "inputs": []}]'

    report = client.post("/profile", files={"file": ("sales.csv", content)}, data={"steps": steps}).json()
    assert report["rows"] == 1200 and report["duplicateRows"] == 0
    assert report["stepLog"] == [{"id": "s1", "label": "Remove duplicate rows", "rowsBefore": 1215, "rowsAfter": 1200}]

    bad = client.post("/profile", files={"file": ("sales.csv", content)}, data={"steps": '[{"type": "nope"}]'})
    assert bad.status_code == 422

    for format, reader in [("csv", pd.read_csv), ("xlsx", pd.read_excel)]:
        response = client.post("/export", files={"file": ("sales.csv", content)}, data={"steps": steps, "format": format})
        exported = reader(io.BytesIO(response.content))
        assert response.status_code == 200 and len(exported) == 1200 and "Région" in exported.columns
