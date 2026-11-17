"""What the quality report adds on top of the counts: bars that lead to their rows, box plots, look-alike values, what a step changed."""

import pandas as pd

from pybi.profiling import bar_rows, distribution, find_issues, profile, profile_column, similar_values
from pybi.steps import run_step, step_changes


def test_each_bar_leads_to_its_rows():
    values = pd.Series(list(range(100)) + [10_000, None], name="amount")
    kind, bars = distribution(values)
    assert kind == "bins" and sum(bar["count"] for bar in bars) == 101
    for bar in bars:
        assert int(bar_rows(values, bar["label"]).sum()) == bar["count"]
    assert bar_rows(values, outliers=True).tolist().count(True) == 1


def test_box_plot_shows_the_outliers():
    column = profile_column(pd.Series([1, 2, 3, 4, 5, 6, 7, 8, 9, 500], name="x"))
    assert column["box"]["outliers"] == [500.0] and column["box"]["high"] == 9.0


def test_every_text_value_is_listed():
    column = profile_column(pd.Series([f"v{i}" for i in range(30)] * 2, name="code"))
    assert len(column["distribution"]) == 30


def test_rows_with_missing_values():
    report = profile(pd.DataFrame({"a": [1, None, None], "b": [None, 2, None]}))
    assert report["missingCells"] == 4 and report["rowsWithMissing"] == 3


def test_similar_values_are_grouped_and_fixed():
    city = pd.Series(["Paris"] * 5 + ["paris "] * 2 + ["Alger"] * 3 + ["Algiers"] + ["Store 1", "Store 2", "Male", "Female"] * 3, name="city")
    groups = similar_values(city)
    assert groups == [["Paris", "paris "], ["Alger", "Algiers"]]
    df = city.to_frame()
    issue = next(issue for issue in find_issues(df, [profile_column(city)]) if issue["kind"] == "similar")
    fixed, _, changed = run_step(df, issue["fixes"][0]["step"], "Fix")
    assert changed == 2 and (fixed["city"] == "paris ").sum() == 0


def test_values_only_spelled_alike_are_left_to_check():
    names = pd.Series(["Austria", "Australia", "Gambia", "Zambia", "Mali", "Malawi", "Paris", "PARIS"] * 2, name="country")
    issues = [issue for issue in find_issues(names.to_frame(), [profile_column(names)]) if issue["kind"] == "similar"]
    assert {issue.get("check", False) for issue in issues if "PARIS" in issue["message"]} == {False}
    assert all(issue.get("check") for issue in issues if "PARIS" not in issue["message"])


def test_free_text_shows_only_its_top_values():
    comments = pd.Series([f"A long comment number {i}, written by hand" for i in range(40)], name="comment")
    assert len(profile_column(comments)["distribution"]) == 8


def test_a_step_on_several_columns():
    df = pd.DataFrame({"a": [1.0, None, 3.0], "b": [None, 5.0, 7.0]})
    result, label, changed = run_step(df, {"type": "fill_missing", "params": {"column": "a", "method": "median", "also_columns": ["b"]}}, "Step")
    assert result.isna().sum().sum() == 0 and changed == 2 and '"b"' in label


def test_step_changes_lists_removed_and_edited_rows():
    df = pd.DataFrame({"a": [1.0, None, 3.0, 3.0], "b": ["x", "y", None, "z"]})
    dropped = step_changes(df, {"type": "fill_missing", "params": {"column": "b", "method": "drop_rows"}})
    assert dropped["removed"]["rowCount"] == 1 and dropped["edited"]["after"]["rowCount"] == 0
    filled = step_changes(df, {"type": "fill_missing", "params": {"column": "a", "method": "constant", "value": "0"}})
    assert filled["edited"]["before"]["rows"] == [{"a": None, "b": "y"}] and filled["edited"]["after"]["rows"] == [{"a": 0.0, "b": "y"}]


def test_a_column_seen_before_is_not_described_again():
    first = profile_column(pd.Series([1, 2, 3], name="n"))
    first["missing"] = 99  # the caller's copy: what is remembered stays right
    assert profile_column(pd.Series([1, 2, 3], name="n"))["missing"] == 0
    assert profile_column(pd.Series([1, 2, None], name="n"))["missing"] == 1  # other values: described again
    assert profile_column(pd.Series(["1", "2", "3"], name="n"))["type"] == "text"  # same text, other type


def test_whole_numbers_are_told_from_decimals():
    assert profile_column(pd.Series([1, 2, None], name="n"))["whole"] is True  # stored as 1.0, 2.0
    assert profile_column(pd.Series([1.5, 2], name="n"))["whole"] is False


def test_more_columns_each_with_their_own_settings():
    df = pd.DataFrame({"city": ["paris", "Alger", "Paris", "algiers"], "a": [1.0, None, 3.0, None], "b": [None, 10.0, 20.0, 60.0]})
    step = {"type": "replace_values", "params": {"column": "city", "find": ["paris"], "replace": "Paris", "also_columns": [{"column": "city", "find": ["algiers"], "replace": "Alger"}]}}
    result, label, _ = run_step(df, step, "Step")
    assert result["city"].tolist() == ["Paris", "Alger", "Paris", "Alger"] and "and 1 more" in label  # the same column twice
    step = {"type": "fill_missing", "params": {"column": "a", "method": "constant", "value": "0", "also_columns": [{"column": "b", "method": "median"}, "a"]}}
    result, _, _ = run_step(df, step, "Step")
    assert result["a"].tolist() == [1, 0, 3, 0] and result["b"].tolist() == [20, 10, 20, 60]  # b: its own method; a plain name keeps the step's


def test_sort_by_several_columns():
    df = pd.DataFrame({"region": ["b", "a", "b", "a"], "amount": [1, 2, 3, 4]})
    step = {"type": "sort_rows", "params": {"column": "region", "descending": False, "also_columns": [{"column": "amount", "descending": True}]}}
    result, label, _ = run_step(df, step, "Step")
    assert result["amount"].tolist() == [4, 2, 3, 1] and 'then "amount", largest first' in label
