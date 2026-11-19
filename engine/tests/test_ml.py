"""ML wizard, what-if predictions and forecasting on the three sample datasets."""

import base64
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.main import app
from pybi.forecast import forecast
from pybi.io import read_table
from pybi.ml import choose_task, predict, train

DATASETS = Path(__file__).parents[2] / "datasets"


def read(filename: str) -> pd.DataFrame:
    return read_table((DATASETS / filename).read_bytes(), filename)[0]


def test_task_is_chosen_from_the_column():
    students = read("students.xlsx")
    assert choose_task(students["final_grade"]) == "regression"
    assert choose_task(students["result"]) == "classification"
    for column, reason in [("student_id", "different on every row"), ("teacher_comment", "free text"), ("enrolled_on", "is a date")]:
        with pytest.raises(ValueError, match=reason):
            choose_task(students[column])
    with pytest.raises(ValueError, match="At least 40 rows"):
        choose_task(students["result"].head(10))


def test_regression_beats_the_baseline_and_finds_the_real_factors():
    # In the generated data, power really depends on load and temperature.
    report, model = train(read("sensors.json"), "power_kw")
    assert report["task"] == "regression" and report["metrics"]["improvement"] > 0.7
    assert report["features"][0]["name"] == "load_percent"
    assert "timestamp" not in [feature["name"] for feature in report["features"]]  # dates are not used
    assert len(report["explanation"]) == 5 and all(isinstance(sentence, str) for sentence in report["explanation"])
    # "auto" compares the four kinds of model and keeps the one with the smallest error on the learning rows.
    scores = {candidate["key"]: candidate["score"] for candidate in report["candidates"]}
    assert len(scores) == 4 and scores[report["algorithm"]] == min(scores.values())
    # A kind of model can also be imposed: nothing is compared then.
    chosen, _ = train(read("sensors.json"), "power_kw", algorithm="tree")
    assert chosen["algorithmName"] == "Decision tree" and chosen["candidates"] == []

    low = predict(model, {"load_percent": 10, "temperature_c": 20, "machine": "M-01"})["prediction"]
    high = predict(model, {"load_percent": 95, "temperature_c": 20, "machine": "M-01"})["prediction"]
    assert high > low + 3  # what-if: more load, more power
    assert isinstance(predict(model, {})["prediction"], float)  # unknown inputs are tolerated


def test_classification_and_leak_warning():
    students = read("students.xlsx")
    report, model = train(students, "result")
    # "result" is computed from "final_grade": a perfect score, and the app must say why it is suspicious.
    assert report["metrics"]["accuracy"] > 0.95 and "final_grade" in report["warnings"][0]

    honest, model = train(students, "result", ["study_hours_per_week", "absences", "previous_grade", "program"])
    assert honest["warnings"] == []
    assert honest["metrics"]["baselineAccuracy"] < honest["metrics"]["accuracy"] < 1
    assert sum(sum(row) for row in honest["confusion"]) == honest["testRows"] and honest["labels"] == ["fail", "pass"]
    strong = predict(model, {"study_hours_per_week": 25, "absences": 0, "previous_grade": 17, "program": "Physics"})
    weak = predict(model, {"study_hours_per_week": 1, "absences": 15, "previous_grade": 4, "program": "Physics"})
    assert strong["prediction"] == "pass" and weak["prediction"] == "fail"
    assert abs(sum(strong["probabilities"].values()) - 1) < 0.01


def test_a_model_that_learns_nothing_says_so():
    # The sales channel was generated at random: nothing can predict it.
    report, _ = train(read("sales.csv"), "Canal")
    assert report["metrics"]["improvement"] < 0.05 and "hardly better" in report["explanation"][1]
    assert report["warnings"] == []


def test_training_is_reproducible_and_models_stay_small():
    first, model = train(read("sales.csv"), "Chiffre d'affaires")
    second, _ = train(read("sales.csv"), "Chiffre d'affaires")
    assert first["metrics"] == second["metrics"] and len(model) < 3_000_000


def test_forecast_on_each_dataset():
    sales = forecast(read("sales.csv"), "Date", "Chiffre d'affaires", "sum")
    assert sales["period"] == "month" and len(sales["history"]) == 24 and len(sales["forecast"]) == 6
    assert sales["forecast"][0]["label"] == "2025-01" and "yearly" in sales["explanation"][2]
    sensors = forecast(read("sensors.json"), "timestamp", "power_kw", "mean", horizon=7)
    assert sensors["period"] == "day" and len(sensors["forecast"]) == 7
    # "auto" averages a power reading and adds up a revenue, like the auto-dashboard.
    assert forecast(read("sensors.json"), "timestamp", "power_kw")["agg"] == "mean"
    assert forecast(read("sales.csv"), "Date", "Chiffre d'affaires")["agg"] == "sum"
    for result in (sales, sensors):
        assert all(point["low"] <= point["value"] <= point["high"] for point in result["forecast"])
        width = [point["high"] - point["low"] for point in result["forecast"]]
        assert width[-1] >= width[0]  # uncertainty never shrinks with distance


def test_forecast_errors_are_explained():
    students = read("students.xlsx")
    with pytest.raises(ValueError, match="not a date column"):
        forecast(students, "program", "final_grade")
    with pytest.raises(ValueError, match="not a number column"):
        forecast(students, "enrolled_on", "program")
    short_history = pd.DataFrame({"day": pd.date_range("2024-01-01", periods=5), "value": [1.0, 2, 3, 4, 5]})
    with pytest.raises(ValueError, match="at least 12"):
        forecast(short_history, "day", "value")


def test_api_train_predict_forecast():
    client = TestClient(app)
    file = {"file": ("students.xlsx", (DATASETS / "students.xlsx").read_bytes())}
    trained = client.post("/ml/train", files=file, data={"target": "final_grade"}).json()
    assert trained["task"] == "regression"
    model = base64.b64decode(trained["model"])
    answer = client.post("/ml/predict", files={"model": ("model.joblib", model)}, data={"inputs": '{"previous_grade": 15}'})
    assert 0 <= answer.json()["prediction"] <= 20
    assert client.post("/ml/train", files=file, data={"target": "student_id"}).status_code == 422
    forecasted = client.post("/forecast", files=file, data={"date": "enrolled_on", "value": "final_grade", "agg": "mean"})
    assert forecasted.status_code == 200 and forecasted.json()["period"] == "day"


def test_training_settings_change_the_split():
    students = read("students.xlsx")
    default, _ = train(students, "result", algorithm="tree")
    report, _ = train(students, "result", algorithm="tree", test_size=0.4, folds=5, seed=7)
    assert report["testRows"] > default["testRows"] and report["settings"] == {"testSize": 0.4, "folds": 5, "seed": 7}
    with pytest.raises(ValueError, match="between 10% and 50%"):
        train(students, "result", test_size=0.9)


def test_an_empty_column_is_not_learned_from():
    students = read("students.xlsx").assign(note=None)
    report, _ = train(students, "result", algorithm="tree")
    assert "note" not in [feature["name"] for feature in report["features"]]
