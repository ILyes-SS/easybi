"""Preparation steps: every one-click fix proposed on the sample datasets must work."""

import io
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.main import app
from pybi.io import read_table
from pybi.profiling import profile
from pybi.steps import apply_steps, run_pipeline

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
        ({"type": "fill_missing", "params": {"column": "a"}}, "missing some of its settings"),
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


def test_free_form_steps():
    df = pd.DataFrame({"city": ["Paris", "paris", "Lyon", None], "sales": [10.0, 30.0, 20.0, 5.0]})

    def run(type, **params):
        return apply_steps(df, [{"type": type, "params": params}])[0]

    assert list(run("rename_column", column="sales", new_name=" revenue ").columns) == ["city", "revenue"]
    assert run("replace_values", column="city", find="paris", replace="Paris")["city"].dropna().tolist() == ["Paris", "Paris", "Lyon"]
    assert run("fill_missing", column="sales", method="constant", value="0")["sales"].dtype == float  # typed "0" stays a number
    assert run("sort_rows", column="sales", descending=True)["sales"].tolist() == [30.0, 20.0, 10.0, 5.0]
    # What the user types is text: it is compared as a number on a number column.
    assert run("filter_rows", column="sales", operator="greater", value="10")["sales"].tolist() == [30.0, 20.0]
    assert run("filter_rows", column="city", operator="contains", value="PAR")["city"].tolist() == ["Paris", "paris"]
    assert run("filter_rows", column="city", operator="not_equals", value="Lyon")["sales"].tolist() == [10.0, 30.0, 5.0]
    assert run("filter_rows", column="city", operator="is_empty")["sales"].tolist() == [5.0]
    for type, params, message in [
        ("rename_column", {"column": "sales", "new_name": "city"}, "already a column"),
        ("filter_rows", {"column": "sales", "operator": "greater", "value": "abc"}, "not a number"),
        ("filter_rows", {"column": "sales", "operator": "equals"}, "Type the value"),
    ]:
        with pytest.raises(ValueError, match=message):
            run(type, **params)


def test_pipeline_branches_and_reports_failures():
    """One file, two branches. A failing step turns red and stops only what comes after it."""
    df = pd.DataFrame({"a": [1.0, 1.0, None], "b": ["x", "x", "y"]})
    steps = [
        {"id": "dedupe", "type": "drop_duplicates", "params": {}, "inputs": []},
        {"id": "after", "type": "sort_rows", "params": {"column": "renamed"}, "inputs": ["rename"]},  # listed before its parent
        {"id": "rename", "type": "rename_column", "params": {"column": "a", "new_name": "renamed"}, "inputs": ["dedupe"]},
        {"id": "broken", "type": "drop_column", "params": {"column": "zzz"}, "inputs": []},  # second branch, from the file
        {"id": "never", "type": "drop_duplicates", "params": {}, "inputs": ["broken"]},
        {"id": "lost", "type": "drop_duplicates", "params": {}, "inputs": ["deleted-step"]},
    ]
    tables, results = run_pipeline(df, steps)
    assert [result["status"] for result in results] == ["ok", "ok", "ok", "error", "skipped", "skipped"]
    assert results[0]["rowsBefore"] == 3 and results[0]["rowsAfter"] == 2
    assert list(tables["after"].columns) == ["renamed", "b"] and len(tables["after"]) == 2
    assert 'needs the column "zzz"' in results[3]["error"] and "not connected" in results[5]["error"]
    assert set(tables) == {"source", "dedupe", "rename", "after"}  # nothing is produced by a step that did not succeed


def test_api_pipeline_preview():
    client = TestClient(app)
    content = (DATASETS / "sales.csv").read_bytes()
    steps = '[{"id": "s1", "type": "drop_duplicates", "params": {}, "inputs": []}, {"id": "s2", "type": "sort_rows", "params": {}, "inputs": ["s1"]}]'
    answer = client.post("/pipeline", files={"file": ("sales.csv", content)}, data={"steps": steps, "preview": "true"}).json()
    assert answer["source"]["rows"] == 1215 and [step["status"] for step in answer["steps"]] == ["ok", "error"]
    assert "columns" in answer["steps"][0] and "columns" not in answer["steps"][1]
    # The preview is about the last step: it received the 1200 rows of s1 and produced nothing.
    assert answer["preview"]["input"]["rowCount"] == 1200 and answer["preview"]["output"] is None
    first = client.post("/pipeline", files={"file": ("sales.csv", content)}, data={"preview": "true"}).json()["preview"]
    assert first["input"] is None and first["output"]["rowCount"] == 1215 and len(first["output"]["rows"]) == 50 and first["issues"]
