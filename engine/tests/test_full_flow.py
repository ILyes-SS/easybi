"""The whole journey on each sample dataset: import -> quality -> preparation -> dashboard -> ML.

One test per domain (business, education, engineering). Nothing in it is
specific to a dataset except the file name: columns are found through their
roles, which is the point of the application.
"""

from pathlib import Path

import pytest

from pybi.charts import dashboard_data
from pybi.forecast import forecast
from pybi.io import read_table
from pybi.ml import predict, train
from pybi.profiling import profile
from pybi.steps import apply_steps
from pybi.suggest import suggest_widgets

DATASETS = Path(__file__).parents[2] / "datasets"


@pytest.mark.parametrize("filename", ["sales.csv", "students.xlsx", "sensors.json"])
def test_full_flow(filename):
    # 1. Import
    raw, options = read_table((DATASETS / filename).read_bytes(), filename)
    assert len(raw) > 100

    # 2. Quality
    report = profile(raw)
    assert report["issues"], "the sample files are messy on purpose"

    # 3. Preparation: apply the recommended fix of every issue found at the start
    steps = [{"id": str(number), "inputs": [], **issue["fixes"][0]["step"]} for number, issue in enumerate(report["issues"])]
    df, log = apply_steps(raw, steps)
    clean = profile(df)
    assert len(log) == len(steps) and clean["duplicateRows"] == 0 and clean["missingCells"] == 0

    # 4. Dashboard: suggested widgets, computed with and without a filter
    roles = {column["name"]: column["role"] for column in clean["columns"]}
    widgets = [{"id": str(number), **widget} for number, widget in enumerate(suggest_widgets(df))]
    data = dashboard_data(df, widgets, [])
    assert len(widgets) >= 8 and not [result for result in data["results"].values() if "error" in result]
    category = next(name for name, choice in data["filterChoices"].items() if "values" in choice and roles[name] == "category")
    filtered = dashboard_data(df, widgets, [{"column": category, "values": data["filterChoices"][category]["values"][:1]}])
    assert 0 < filtered["rows"] < data["rows"]

    # 5. Machine learning: predict the last measure from the other columns, then ask "what if"
    measures = [name for name, role in roles.items() if role == "measure"]
    model_report, model_file = train(df, measures[-1])
    # (a measure with few distinct values, like a 1-5 rating, is treated as a classification)
    assert model_report["explanation"] and "improvement" in model_report["metrics"]
    typical = {feature["name"]: feature["default"] for feature in model_report["features"]}
    expected_type = float if model_report["task"] == "regression" else str
    assert isinstance(predict(model_file, typical)["prediction"], expected_type)

    # 6. Forecast the first measure over the date column
    date = next(name for name, role in roles.items() if role == "date")
    result = forecast(df, date, measures[0])
    assert len(result["history"]) >= 12 and len(result["forecast"]) >= 1 and len(result["explanation"]) == 4
