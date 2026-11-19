"""Preparation steps: every one-click fix proposed on the sample datasets must work."""

import io
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.main import app
from pybi.io import read_table
from pybi.profiling import profile
from pybi.steps import apply_steps, run_pipeline, step_changes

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


def test_replace_keeps_empty_cells_empty():
    df = pd.DataFrame({"a": pd.array(["x", None, "y"], dtype="string")})
    replaced = apply_steps(df, [{"type": "replace_values", "params": {"column": "a", "find": "x", "replace": "w"}}])[0]["a"]
    assert replaced.tolist()[0] == "w" and pd.isna(replaced.iloc[1]) and replaced.iloc[2] == "y"


def test_pipeline_counts_changed_rows():
    """A step that keeps the rows says how many it changed. Sorting or removing rows changes none."""
    df = pd.DataFrame({"a": [3.0, None, 1.0, None], "b": ["x", "y", "y", "z"]})
    steps = [
        {"id": "fill", "type": "fill_missing", "params": {"column": "a", "method": "constant", "value": "0"}, "inputs": []},
        {"id": "sort", "type": "sort_rows", "params": {"column": "a"}, "inputs": ["fill"]},
        {"id": "keep", "type": "filter_rows", "params": {"column": "b", "operator": "equals", "value": "y"}, "inputs": ["sort"]},
        {"id": "sql", "type": "sql_query", "params": {"query": "SELECT * FROM data"}, "inputs": ["keep"]},
    ]
    _, results = run_pipeline(df, steps)
    assert [result["rowsChanged"] for result in results] == [2, 0, 0, 0]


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
    # With "tables", every node that produced data carries its first rows: the canvas shows them without asking again.
    run = client.post("/pipeline", files={"file": ("sales.csv", content)}, data={"steps": steps, "tables": "true"}).json()
    assert run["source"]["table"]["rowCount"] == 1215 and run["steps"][0]["table"]["rowCount"] == 1200 and "table" not in run["steps"][1]
    # ... and its quality problems: the file has duplicates, the deduplicated data no longer does.
    assert any(issue["kind"] == "duplicates" for issue in run["source"]["issues"])
    assert not any(issue["kind"] == "duplicates" for issue in run["steps"][0]["issues"])


def test_formats_features_and_sql():
    df = pd.DataFrame({
        "amount": ["1 234,50", "99", "n/a", None], "when": pd.to_datetime(["2024-01-15", "2024-02-20", "2024-07-01", None]),
        "price": [10.0, 20.0, 30.0, 40.0], "qty": [2, 0, 1, 5],
    })

    def run(type, **params):
        return apply_steps(df, [{"type": type, "params": params}])

    fixed, log = run("change_type", column="amount", to="number")
    assert fixed["amount"].tolist()[:2] == [1234.5, 99.0] and "1 values could not be read" in log[0]["label"]
    with pytest.raises(ValueError, match="can be read as a date"):
        run("change_type", column="amount", to="date")

    assert run("compute_column", new_name="total", left="price", operator="multiply", right="qty")[0]["total"].tolist() == [20.0, 0.0, 30.0, 200.0]
    assert run("compute_column", new_name="ttc", left="price", operator="multiply", value="1.2")[0]["ttc"].tolist()[0] == 12.0
    assert run("compute_column", new_name="unit", left="price", operator="divide", right="qty")[0]["unit"].isna().sum() == 1  # ÷ 0 gives an empty cell
    # Any number of columns, in order, and operations over a whole row.
    assert run("compute_column", new_name="x", columns=["price", "qty", "qty"], operator="subtract")[0]["x"].tolist() == [6.0, 20.0, 28.0, 30.0]
    assert run("compute_column", new_name="avg", columns=["price", "qty"], operator="average")[0]["avg"].tolist() == [6.0, 10.0, 15.5, 22.5]
    assert run("compute_column", new_name="top", columns=["price", "qty"], operator="max")[0]["top"].tolist()[0] == 10.0
    joined, log = run("compute_column", new_name="label", columns=["qty", "amount"], operator="concat", separator=" - ")
    assert joined["label"].tolist() == ["2 - 1 234,50", "0 - 99", "1 - n/a", "5 - "] and '"qty", "amount" joined' in log[0]["label"]
    with pytest.raises(ValueError, match="not a number column"):
        run("compute_column", new_name="bad", columns=["price", "amount"], operator="add")
    assert run("date_part", column="when", part="month_name")[0]["when (month name)"].tolist()[:2] == ["January", "February"]
    assert run("bin_numbers", column="price", bins=2)[0]["price (group)"].nunique() == 2

    result, _ = run("sql_query", query='SELECT qty, price * qty AS total, "when" FROM data WHERE price > 10 ORDER BY total DESC;')
    assert result["total"].tolist() == [200.0, 30.0, 0.0] and pd.api.types.is_datetime64_any_dtype(result["when"])  # dates survive the trip
    # A query may only read the table: it cannot change it, reach files or run forever.
    for query, message in [
        ("DROP TABLE data", "not authorized"), ("ATTACH DATABASE '/tmp/x.db' AS x", "not authorized"),
        ("PRAGMA database_list", "not authorized"), ("SELECT * FROM nowhere", "no such table"), ("", "Type a query"),
        ("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT count(*) FROM n", "took too long"),
    ]:
        with pytest.raises(ValueError, match=message):
            run("sql_query", query=query)


def test_merge_with_another_source():
    orders = pd.DataFrame({"client": ["a", "b", "z"], "total": [10, 20, 30]})
    clients = pd.DataFrame({"code": ["a", "b"], "city": ["Paris", "Lyon"], "total": [1, 2]})
    sources = {"d1@": (clients, "clients")}

    def run(**params):
        return apply_steps(orders, [{"type": "merge", "params": {"dataset": "d1", **params}}], sources)

    joined, log = run(how="join", on="client", right_on="code")
    assert joined["city"].tolist()[:2] == ["Paris", "Lyon"] and len(joined) == 3 and "total (2)" in joined.columns
    assert log[0]["label"] == 'Add the columns of "clients" where "client" matches'
    assert len(run(how="join", on="client", right_on="code", kind="inner")[0]) == 2
    assert len(run(how="append")[0]) == 5
    with pytest.raises(ValueError, match="Choose the data to merge with"):
        apply_steps(orders, [{"type": "merge", "params": {"dataset": "unknown"}}], sources)
    with pytest.raises(ValueError, match='has no column "client"'):
        run(how="join", on="client")
    # Relationships between the rows, checked on the keys, and the other kinds of join.
    assert run(how="join", on="client", right_on="code", relation="many_to_one")[1][0]["label"].endswith("(many to one)")
    assert len(run(how="join", on="client", right_on="code", kind="outer")[0]) == 3
    assert run(how="join", on="client", right_on="code", kind="right")[0]["client"].tolist() == ["a", "b"]
    visits = pd.DataFrame({"code": ["a", "a", "b"], "day": [1, 2, 3]})
    sources["d2@"] = (visits, "visits")
    many = apply_steps(orders, [{"type": "merge", "params": {"dataset": "d2", "how": "join", "on": "client", "right_on": "code", "relation": "many_to_many"}}], sources)[0]
    assert len(many) == 4  # "a" twice, "b" once, "z" without a match
    with pytest.raises(ValueError, match='"code" is repeated in "visits", so the rows are not related one to one'):
        apply_steps(orders, [{"type": "merge", "params": {"dataset": "d2", "how": "join", "on": "client", "right_on": "code", "relation": "one_to_one"}}], sources)
    huge = pd.DataFrame({"k": [1] * 1500})
    with pytest.raises(ValueError, match="more than 1,000,000 rows"):
        apply_steps(huge, [{"type": "merge", "params": {"dataset": "h", "how": "join", "on": "k", "relation": "many_to_many"}}], {"h@": (huge, "huge")})


def test_file_nodes_bring_another_file():
    """A "file" step starts a branch with another uploaded file; a merge can then combine it with the main one."""
    orders = pd.DataFrame({"client": ["a", "b"], "total": [10, 20]})
    clients = pd.DataFrame({"code": ["a", "b"], "city": ["Paris", "Lyon"]})
    file_step = {"id": "f", "type": "file", "params": {"file": "k1.csv", "name": "clients.csv"}, "inputs": []}
    sources = {"file:k1.csv": (clients, "clients.csv")}
    tables, results = run_pipeline(orders, [file_step], sources)
    assert results[0]["status"] == "ok" and results[0]["label"] == "clients.csv" and list(tables["f"].columns) == ["code", "city"]
    sources["d@f"] = (tables["f"], "clients.csv")
    merged = apply_steps(orders, [{"type": "merge", "params": {"dataset": "d", "step": "f", "how": "join", "on": "client", "right_on": "code"}}], sources)[0]
    assert merged["city"].tolist() == ["Paris", "Lyon"]
    _, results = run_pipeline(orders, [{**file_step, "params": {}}])
    assert results[0]["status"] == "error" and results[0]["error"] == "Upload a file in this node."


def test_api_merges_a_second_file():
    """The second file travels with the request, with its own steps, and is merged by the engine."""
    client = TestClient(app)
    sales = (DATASETS / "sales.csv").read_bytes()
    steps = '[{"id": "m", "type": "merge", "params": {"dataset": "other", "how": "append"}, "inputs": []}]'
    meta = '[{"key": "other@", "name": "sales again", "options": {}, "steps": [{"type": "drop_duplicates", "params": {}}]}]'
    files = [("file", ("sales.csv", sales)), ("others", ("sales.csv", sales))]
    report = client.post("/profile", files=files, data={"steps": steps, "others_meta": meta}).json()
    assert report["rows"] == 1215 + 1200 and report["stepLog"][0]["label"] == 'Add the rows of "sales again"'


def test_replace_if_uses_the_other_rows():
    df = pd.DataFrame({"age": [10, 20, 30, 16, 40], "city": ["a", "b", "b", "a", "c"]})
    result, log = apply_steps(df, [{"type": "replace_if", "params": {"column": "age", "operator": "less", "value": "18", "by": "mean"}}])
    assert result["age"].tolist() == [30.0, 20.0, 30.0, 30.0, 40.0]  # the average of 20, 30 and 40
    assert "where" in log[0]["label"] and "18" in log[0]["label"]
    by_city = {"column": "age", "where": "city", "operator": "equals", "value": "a", "by": "constant", "new_value": "0"}
    assert apply_steps(df, [{"type": "replace_if", "params": by_city}])[0]["age"].tolist() == [0, 20, 30, 0, 40]
    with pytest.raises(ValueError, match="no other row"):
        apply_steps(df, [{"type": "replace_if", "params": {"column": "age", "operator": "less", "value": "100", "by": "median"}}])


def test_edit_table_by_hand():
    df = pd.DataFrame({"name": ["a", "b", "c"], "age": [10, 20, 30]})
    edits = [
        {"action": "set_cell", "row": 0, "column": "age", "value": "12.5"},
        {"action": "delete_row", "row": 1},
        {"action": "add_row", "row": 0},
        {"action": "set_cell", "row": 0, "column": "name", "value": "z"},
        {"action": "add_column", "column": "note", "value": "ok"},
        {"action": "delete_column", "column": "note"},
    ]
    result, log = apply_steps(df, [{"type": "edit_table", "params": {"edits": edits}}])
    assert result["name"].tolist() == ["z", "a", "c"]
    assert result["age"].iloc[1:].tolist() == [12.5, 30.0] and pd.isna(result["age"].iloc[0])
    assert "6 changes" in log[0]["label"]
    assert step_changes(df, {"type": "edit_table", "params": {"edits": edits[:1]}})["edited"]["after"]["rowCount"] == 1
    for bad, message in [({"action": "delete_row", "row": 9}, "not in this data"), ({"action": "set_cell", "row": 0, "column": "zzz", "value": "1"}, "not in this data"),
                         ({"action": "set_cell", "row": 0, "column": "age", "value": "abc"}, "not a number")]:
        with pytest.raises(ValueError, match=message):
            apply_steps(df, [{"type": "edit_table", "params": {"edits": [bad]}}])
