"""Regenerates the three sample datasets. Run from engine/: uv run python ../datasets/generate.py

They are deliberately messy (different formats, missing values, duplicates,
outliers) to exercise import and the quality report, and each contains a
real pattern so the ML and forecasting features have something to find.
The seed is fixed, so the files are identical on every run.
"""

from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).parent
rng = np.random.default_rng(42)


def blank_out(df: pd.DataFrame, column: str, share: float) -> None:
    """Erase a random share of a column's values, to simulate missing data."""
    df.loc[rng.random(len(df)) < share, column] = np.nan


def french_number(value: float) -> str:
    """Format 1234.5 as "1 234,50", like a French Excel export."""
    return "" if pd.isna(value) else f"{value:,.2f}".replace(",", " ").replace(".", ",")


def make_sales() -> None:
    """Business: French-style CSV (";" separator, cp1252, dd/mm/yyyy, "1 234,50")."""
    n = 1200
    dates = pd.Timestamp("2023-01-01") + pd.to_timedelta(rng.integers(0, 730, n), unit="D")
    categories = {"Électronique": 320, "Mobilier": 180, "Vêtements": 45, "Alimentation": 12}
    category = rng.choice(list(categories), n, p=[0.25, 0.15, 0.3, 0.3])
    quantity = rng.integers(1, 9, n).astype(float)
    discount = rng.choice([0, 5, 10, 20], n, p=[0.5, 0.2, 0.2, 0.1])
    base_price = np.array([categories[c] for c in category]) * rng.normal(1, 0.15, n)
    # Sales grow over time and peak at the end of each year (for forecasting).
    season = 1 + 0.3 * np.isin(dates.month, [11, 12]) + 0.0004 * (dates - dates.min()).days
    revenue = base_price * quantity * (1 - discount / 100) * season
    df = pd.DataFrame({
        "N° commande": [f"CMD-{i:05d}" for i in range(1, n + 1)],
        "Date": dates.strftime("%d/%m/%Y"),
        "Région": rng.choice(["Nord", "Sud", "Est", "Ouest", "Centre"], n),
        "Catégorie": category,
        "Canal": rng.choice(["Boutique", "En ligne", "Revendeur"], n, p=[0.4, 0.45, 0.15]),
        "Quantité": quantity,
        "Remise (%)": discount,
        "Chiffre d'affaires": revenue,
        "Satisfaction client": rng.integers(1, 6, n).astype(float),
    }).sort_values("Date", key=lambda s: pd.to_datetime(s, dayfirst=True)).reset_index(drop=True)
    df.loc[rng.choice(n, 4, replace=False), "Chiffre d'affaires"] *= 40  # data-entry errors
    blank_out(df, "Région", 0.04)
    blank_out(df, "Satisfaction client", 0.12)
    blank_out(df, "Chiffre d'affaires", 0.02)
    df = pd.concat([df, df.sample(15, random_state=1)])  # duplicated export lines
    df["Chiffre d'affaires"] = df["Chiffre d'affaires"].map(french_number)
    df.to_csv(HERE / "sales.csv", sep=";", index=False, encoding="cp1252")


def make_students() -> None:
    """Education: Excel file with typed cells, free-text comments and a pass/fail result."""
    n = 400
    hours = rng.gamma(4, 2.5, n).round(1)
    absences = rng.poisson(4, n).astype(float)
    previous = rng.normal(11, 3, n).clip(0, 20).round(1)
    # The final grade really depends on study time, absences and past results.
    final = (0.55 * previous + 0.45 * hours - 0.35 * absences + rng.normal(2.5, 1.5, n)).clip(0, 20).round(1)
    comments = ["Good progress this term", "Needs to participate more in class", "Excellent and consistent work",
                "Often late with homework assignments", "Very motivated, keeps improving", None]
    df = pd.DataFrame({
        "student_id": np.arange(1001, 1001 + n),
        "gender": rng.choice(["F", "M"], n),
        "program": rng.choice(["Computer Science", "Mathematics", "Physics", "Economics"], n),
        "scholarship": rng.choice(["yes", "no"], n, p=[0.3, 0.7]),
        "study_hours_per_week": hours,
        "absences": absences,
        "previous_grade": previous,
        "final_grade": final,
        "result": np.where(final >= 10, "pass", "fail"),
        "enrolled_on": pd.Timestamp("2025-09-01") + pd.to_timedelta(rng.integers(0, 30, n), unit="D"),
        "teacher_comment": [f"{rng.choice(comments[:-1])} ({i})" if rng.random() > 0.3 else None for i in range(n)],
    })
    df.loc[rng.choice(n, 3, replace=False), "study_hours_per_week"] = [95, 120, 88]  # impossible values
    blank_out(df, "absences", 0.08)
    blank_out(df, "previous_grade", 0.05)
    blank_out(df, "program", 0.03)
    pd.concat([df, df.sample(6, random_state=1)]).to_excel(HERE / "students.xlsx", index=False)


def make_sensors() -> None:
    """Engineering: JSON records, hourly readings with ISO timestamps from 3 machines."""
    hours = pd.date_range("2026-03-01", periods=24 * 45, freq="h")
    frames = []
    for machine in ["M-01", "M-02", "M-03"]:
        n = len(hours)
        daily = np.sin((hours.hour.to_numpy() - 8) / 24 * 2 * np.pi)
        temperature = 22 + 6 * daily + rng.normal(0, 1, n)
        load = (55 + 30 * daily + rng.normal(0, 8, n)).clip(5, 100)
        vibration = 0.8 + 0.02 * load + rng.normal(0, 0.15, n)
        # Energy use really depends on load and temperature.
        power = 1.5 + 0.09 * load + 0.12 * (temperature - 22) + rng.normal(0, 0.4, n)
        status = np.where(vibration > 2.9, "alert", "ok")
        frames.append(pd.DataFrame({
            "timestamp": hours.strftime("%Y-%m-%dT%H:%M:%S"), "machine": machine,
            "temperature_c": temperature.round(2), "load_percent": load.round(1),
            "vibration_mm_s": vibration.round(3), "power_kw": power.round(3), "status": status,
        }))
    df = pd.concat(frames).sort_values(["timestamp", "machine"]).reset_index(drop=True)
    df.loc[rng.choice(len(df), 8, replace=False), "temperature_c"] = 150.0  # sensor glitches
    blank_out(df, "vibration_mm_s", 0.06)
    blank_out(df, "power_kw", 0.03)
    df.to_json(HERE / "sensors.json", orient="records", indent=1)


if __name__ == "__main__":
    make_sales()
    make_students()
    make_sensors()
    print("Wrote sales.csv, students.xlsx and sensors.json")
