"""Chart and KPI numbers, checked against plain pandas on the three sample datasets."""

from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

from api.main import app
from pybi.charts import apply_filters, dashboard_data, filter_choices, widget_data
from pybi.io import read_table

DATASETS = Path(__file__).parents[2] / "datasets"


def read(filename: str) -> pd.DataFrame:
    return read_table((DATASETS / filename).read_bytes(), filename)[0]


def test_bar_by_category_matches_pandas():
    df = read("sales.csv")
    data = widget_data(df, {"kind": "chart", "chart": "bar", "x": "Région", "y": "Quantité", "agg": "sum"})
    expected = df.groupby("Région")["Quantité"].sum().sort_values(ascending=False)
    assert data["x"] == list(expected.index) and data["series"][0]["data"] == expected.tolist()
    assert data["xIsDate"] is False


def test_line_by_month_is_in_time_order():
    df = read("sales.csv")
    data = widget_data(df, {"kind": "chart", "chart": "line", "x": "Date", "y": "Quantité", "agg": "mean", "dateUnit": "month"})
    assert data["xIsDate"] and data["x"][0] == "2023-01" and data["x"] == sorted(data["x"]) and len(data["x"]) == 24
    auto = widget_data(df, {"kind": "chart", "chart": "line", "x": "Date", "agg": "count"})
    assert len(auto["x"]) <= 60 and sum(auto["series"][0]["data"]) == len(df)


def test_grouping_gives_one_series_per_group():
    df = read("sensors.json")
    data = widget_data(df, {"kind": "chart", "chart": "line", "x": "timestamp", "y": "power_kw", "agg": "mean",
                            "groupBy": "machine", "dateUnit": "day"})
    assert [series["name"] for series in data["series"]] == ["M-01", "M-02", "M-03"]
    assert all(len(series["data"]) == len(data["x"]) == 45 for series in data["series"])


def test_scatter_histogram_and_kpi():
    df = read("students.xlsx")
    scatter = widget_data(df, {"kind": "chart", "chart": "scatter", "x": "previous_grade", "y": "final_grade", "groupBy": "result"})
    assert {series["name"] for series in scatter["series"]} == {"pass", "fail"}
    assert len(scatter["series"][0]["data"][0]) == 2
    histogram = widget_data(df, {"kind": "chart", "chart": "histogram", "x": "final_grade"})
    assert len(histogram["x"]) == 12 and sum(histogram["series"][0]["data"]) == df["final_grade"].notna().sum()
    few_values = widget_data(read("sales.csv"), {"kind": "chart", "chart": "histogram", "x": "Quantité"})
    assert few_values["x"] == ["1", "2", "3", "4", "5", "6", "7", "8"]  # one bar per value, no empty gaps
    assert widget_data(df, {"kind": "kpi", "agg": "count"}) == {"value": len(df)}
    assert widget_data(df, {"kind": "kpi", "column": "final_grade", "agg": "mean"})["value"] == round(df["final_grade"].mean(), 4)


def test_filters():
    df = read("sales.csv")
    assert set(apply_filters(df, [{"column": "Région", "values": ["Nord", "Sud"]}])["Région"]) == {"Nord", "Sud"}
    march = apply_filters(df, [{"column": "Date", "min": "2023-03-01", "max": "2023-03-31"}])
    assert len(march) == ((df["Date"].dt.year == 2023) & (df["Date"].dt.month == 3)).sum() > 0
    assert apply_filters(df, [{"column": "Quantité", "min": 7}])["Quantité"].min() == 7
    assert len(apply_filters(df, [{"column": "Remise (%)", "values": ["20"]}])) == (df["Remise (%)"] == 20).sum()
    assert len(apply_filters(df, [{"column": "not a column", "values": ["x"]}])) == len(df)


def test_broken_widget_does_not_break_the_dashboard():
    df = read("sales.csv")
    result = dashboard_data(df, [
        {"id": "ok", "kind": "kpi", "agg": "count"},
        {"id": "gone", "kind": "chart", "chart": "bar", "x": "Deleted column", "agg": "count"},
        {"id": "text", "kind": "chart", "chart": "bar", "x": "Région", "y": "Canal", "agg": "sum"},
    ], [{"column": "Région", "values": ["Nord"]}])
    assert result["results"]["ok"] == {"value": result["rows"]} and result["rows"] < result["totalRows"]
    assert "no longer in the data" in result["results"]["gone"]["error"]
    assert "not a number column" in result["results"]["text"]["error"]


def test_api_dashboard_data():
    response = TestClient(app).post(
        "/dashboard-data",
        files={"file": ("sales.csv", (DATASETS / "sales.csv").read_bytes())},
        data={"steps": '[{"type": "drop_duplicates"}]', "widgets": '[{"id": "k", "kind": "kpi", "agg": "count"}]'},
    )
    body = response.json()
    assert (body["rows"], body["totalRows"], body["results"]) == (1200, 1200, {"k": {"value": 1200}})
    assert body["filterChoices"]["Canal"] == {"values": ["Boutique", "En ligne", "Revendeur"]}


def test_filter_choices():
    choices = filter_choices(read("sales.csv"))
    assert choices["Date"] == {"min": "2023-01-04", "max": "2024-12-30"}
    assert choices["Quantité"] == {"min": 1.0, "max": 8.0}
    assert "N° commande" not in choices  # 1,200 distinct values: useless as a checklist


def test_box_plot_matches_pandas():
    df = read("sales.csv")
    box = widget_data(df, {"kind": "chart", "chart": "boxplot", "x": "Région", "y": "Quantité"})
    first = df[df["Région"] == box["x"][0]]["Quantité"]
    assert box["boxes"][0] == [first.min(), first.quantile(0.25), first.median(), first.quantile(0.75), first.max()]


def test_indicators_on_any_column():
    df = pd.DataFrame({"region": ["N", "S", "N", None], "qty": [1.0, 2, 5, 5]})
    assert widget_data(df, {"kind": "kpi", "column": "region", "agg": "distinct"}) == {"value": 2}
    assert widget_data(df, {"kind": "kpi", "column": "region", "agg": "share", "value": "N"}) == {"value": 50.0}  # of all 4 rows
    assert widget_data(df, {"kind": "kpi", "column": "qty", "agg": "share", "value": "5"}) == {"value": 50.0}  # "5" read as a number
