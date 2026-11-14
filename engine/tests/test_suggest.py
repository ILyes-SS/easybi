"""Auto-dashboard: every suggested widget must compute, on each sample dataset."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.main import app
from pybi.charts import widget_data
from pybi.io import read_table
from pybi.suggest import default_aggregation, suggest_widgets

DATASETS = Path(__file__).parents[2] / "datasets"


@pytest.mark.parametrize("filename", ["sales.csv", "students.xlsx", "sensors.json"])
def test_suggestions_all_compute(filename):
    df = read_table((DATASETS / filename).read_bytes(), filename)[0]
    widgets = suggest_widgets(df)
    kinds = [widget.get("chart", "kpi") for widget in widgets]
    assert kinds.count("kpi") == 4 and 4 <= len(widgets) - 4 <= 6
    assert {"line", "bar", "histogram", "scatter"} <= set(kinds)  # all three files have a date, a category and measures
    for widget in widgets:
        assert "error" not in widget_data(df, widget), widget


def test_suggestions_use_roles_not_names():
    df = read_table((DATASETS / "sensors.json").read_bytes(), "sensors.json")[0]
    line = next(widget for widget in suggest_widgets(df) if widget.get("chart") == "line")
    assert line["x"] == "timestamp" and line["agg"] == "mean"  # a temperature is averaged, never summed
    assert default_aggregation("Quantité") == "sum" and default_aggregation("final_grade") == "mean"


def test_suggestions_without_dates_or_categories():
    import pandas as pd

    only_numbers = pd.DataFrame({"a": [1.5, 2.5, 3.5, 9.0], "b": [2.0, 4.1, 6.2, 1.0]})
    kinds = [widget.get("chart", "kpi") for widget in suggest_widgets(only_numbers)]
    assert kinds == ["kpi", "kpi", "kpi", "histogram", "scatter"]
    assert suggest_widgets(pd.DataFrame({"name": ["x", "y"]}))  == [{"kind": "kpi", "column": None, "agg": "count"}]


def test_api_suggest():
    response = TestClient(app).post("/suggest", files={"file": ("sales.csv", (DATASETS / "sales.csv").read_bytes())})
    assert response.status_code == 200 and len(response.json()["widgets"]) >= 8
