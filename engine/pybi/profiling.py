"""Data quality report: what is in each column and what is wrong with it."""

import json

import numpy as np
import pandas as pd

from pybi.roles import detect_role, detect_type

PREVIEW_ROWS = 100


def to_records(df: pd.DataFrame) -> list[dict]:
    """Convert rows to JSON-safe dicts (NaN becomes null, dates become ISO text)."""
    return json.loads(df.to_json(orient="records", date_format="iso"))


def short(number: float) -> str:
    """Format a number for a chart label: 38551.19 -> "38,551.19", 5.0 -> "5"."""
    return f"{number:,.2f}".rstrip("0").rstrip(".")


def outlier_bounds(values: pd.Series, factor: float = 1.5) -> tuple[float, float]:
    """Return the (low, high) limits outside which a value is an outlier (IQR rule).

    A value is an outlier when it lies more than `factor` x IQR outside the
    middle 50% of the data (1.5 is the rule a box plot uses; 3 keeps only the
    extreme ones). It needs no assumption about the distribution, unlike the z-score.
    """
    q1, q3 = values.quantile(0.25), values.quantile(0.75)
    margin = factor * (q3 - q1)
    return float(q1 - margin), float(q3 + margin)


def find_outliers(values: pd.Series, factor: float = 1.5) -> pd.Series:
    """Return a True/False mask of the outliers in a numeric column."""
    low, high = outlier_bounds(values, factor)
    return (values < low) | (values > high)


def number_distribution(values: pd.Series) -> tuple[str, list[dict]]:
    """Bars describing how a numeric column is spread.

    - Few distinct values (a rating, a discount rate): one bar per value.
    - Otherwise a histogram. Outliers are gathered into the first and last
      bars ("... and above"); without this, a few huge values would squash
      everything else into a single bar.
    """
    if values.nunique() <= 12:
        counts = values.value_counts().sort_index()
        return "values", [{"label": short(value), "count": int(count)} for value, count in counts.items()]

    low, high = outlier_bounds(values)
    counts, edges = np.histogram(values.clip(low, high), bins=12)
    bars = [{"label": f"{short(edges[i])} to {short(edges[i + 1])}", "count": int(counts[i])} for i in range(len(counts))]
    if values.min() < low:
        bars[0]["label"] = f"{short(edges[1])} and below"
    if values.max() > high:
        bars[-1]["label"] = f"{short(edges[-2])} and above"
    return "bins", bars


PERIODS = {"day": "D", "week": "W", "month": "M", "quarter": "Q", "year": "Y"}


def pick_period(dates: pd.Series, max_bars: int = 60) -> str:
    """Name of the finest period (day ... year) that splits these dates into at most `max_bars` groups."""
    for name, code in PERIODS.items():
        if dates.dt.to_period(code).nunique() <= max_bars:
            return name
    return "year"


def to_period_labels(dates: pd.Series, period: str) -> pd.Series:
    """Replace each date by the label of its period, e.g. "2024-03" for a month.

    Labels sort correctly as text. Days and weeks are labelled by their first day.
    """
    periods = dates.dt.to_period(PERIODS[period])
    if period in ("day", "week"):
        return periods.dt.start_time.dt.strftime("%Y-%m-%d")
    return periods.astype(str)


def date_distribution(values: pd.Series) -> tuple[str, list[dict]]:
    """Rows per period, using the finest period that gives at most 60 bars."""
    period = pick_period(values)
    counts = to_period_labels(values, period).value_counts().sort_index()
    return period, [{"label": label, "count": int(count)} for label, count in counts.items()]


def profile_column(column: pd.Series) -> dict:
    """Describe one column: type, role, missing/unique/outlier counts and a distribution."""
    kind = detect_type(column)
    values = column.dropna()
    info = {
        "name": str(column.name),
        "type": kind,
        "role": detect_role(column),
        "missing": int(column.isna().sum()),
        "unique": int(values.nunique()),
        "outliers": 0,
        "stats": {},
        "distribution": [],  # [{label, count}], drawn as small bars in the UI
        "distributionKind": "values",  # "values": one bar per value, "bins": number ranges, or a period name for dates
    }
    if values.empty:
        return info

    if kind == "number":
        info["outliers"] = int(find_outliers(values).sum())
        info["stats"] = {name: float(getattr(values, name)()) for name in ("min", "max", "mean", "median")}
        info["distributionKind"], info["distribution"] = number_distribution(values)
    elif kind == "date":
        info["stats"] = {"min": values.min().isoformat(), "max": values.max().isoformat()}
        info["distributionKind"], info["distribution"] = date_distribution(values)
    else:
        top = values.astype(str).value_counts().head(8)
        info["distribution"] = [{"label": label, "count": int(count)} for label, count in top.items()]
    return info


def fix(label: str, step_type: str, **params) -> dict:
    """A proposed fix: a button label and the preparation step it would add."""
    return {"label": label, "step": {"type": step_type, "params": params}}


def missing_value_fixes(info: dict) -> list[dict]:
    """Ways to fix the missing values of a column, the recommended one first.

    The recommendation depends on the column's role: a typical number for
    measures, an explicit label for text (inventing a category would hide the
    fact that the value is unknown), and nothing but removal for dates and ids.
    """
    name = info["name"]
    remove = fix("Remove those rows", "fill_missing", column=name, method="drop_rows")
    if info["type"] == "number" and info["role"] == "measure":
        return [
            fix("Fill with the median", "fill_missing", column=name, method="median"),
            fix("Fill with the average", "fill_missing", column=name, method="mean"),
            remove,
        ]
    if info["role"] == "category" and info["type"] == "text":
        return [
            fix('Fill with "Unknown"', "fill_missing", column=name, method="constant", value="Unknown"),
            fix("Fill with the most frequent value", "fill_missing", column=name, method="mode"),
            remove,
        ]
    if info["role"] == "text":
        return [fix('Fill with "Not provided"', "fill_missing", column=name, method="constant", value="Not provided"), remove]
    return [remove]


def find_issues(df: pd.DataFrame, columns: list[dict]) -> list[dict]:
    """List quality problems in plain language, each with one-click fixes.

    An issue is {kind, column, count, message, fixes}. `fixes` come from `fix()`;
    the first one is the recommended one.
    """
    issues = []

    def add(kind: str, column: str | None, count: int, message: str, fixes: list[dict]) -> None:
        issues.append({"kind": kind, "column": column, "count": count, "message": message, "fixes": fixes})

    duplicates = int(df.duplicated().sum())
    if duplicates:
        add("duplicates", None, duplicates, f"{duplicates} rows are exact copies of another row.",
            [fix("Remove duplicates", "drop_duplicates")])
    for info in columns:
        name, rows = info["name"], len(df)
        remove_column = [fix("Remove this column", "drop_column", column=name)]
        if info["missing"] == rows:
            add("empty_column", name, rows, f'"{name}" is completely empty.', remove_column)
            continue
        if info["missing"]:
            add("missing", name, info["missing"],
                f'"{name}" has {info["missing"]} missing values ({info["missing"] / rows:.0%} of rows).',
                missing_value_fixes(info))
        if info["outliers"] and info["role"] == "measure":
            add("outliers", name, info["outliers"], f'"{name}" has {info["outliers"]} unusually high or low values.', [
                fix("Cap to the normal range", "handle_outliers", column=name, method="cap", factor=1.5),
                fix("Cap only the extreme ones", "handle_outliers", column=name, method="cap", factor=3),
                fix("Remove those rows", "handle_outliers", column=name, method="remove", factor=1.5),
            ])
        if info["unique"] == 1 and rows > 1:
            add("constant", name, rows, f'"{name}" has the same value on every row, so it carries no information.',
                remove_column)
    return issues


def column_summary(df: pd.DataFrame) -> list[dict]:
    """The name, type and role of every column: the light description the interface needs to offer choices."""
    return [{"name": str(name), "type": detect_type(df[name]), "role": detect_role(df[name])} for name in df.columns]


def table_preview(df: pd.DataFrame, rows: int = 50) -> dict:
    """The first rows of a table with its columns and its real size, to show what flows between two steps."""
    return {"columns": column_summary(df), "rows": to_records(df.head(rows)), "rowCount": len(df)}


def profile(df: pd.DataFrame) -> dict:
    """Build the full quality report for a table.

    Returns a JSON-safe dict: row/column counts, duplicate count, one entry
    per column (see `profile_column`), the list of issues and a row preview.
    """
    columns = [profile_column(df[name]) for name in df.columns]
    cells = df.size or 1
    return {
        "rows": len(df),
        "columnCount": len(df.columns),
        "duplicateRows": int(df.duplicated().sum()),
        "missingCells": int(df.isna().sum().sum()),
        "missingPercent": round(100 * float(df.isna().sum().sum()) / cells, 1),
        "columns": columns,
        "issues": find_issues(df, columns),
        "preview": to_records(df.head(PREVIEW_ROWS)),
    }
