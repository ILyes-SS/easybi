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


def date_distribution(values: pd.Series) -> tuple[str, list[dict]]:
    """Rows per period, using the finest period that gives at most 60 bars."""
    for period, name in [("D", "day"), ("W", "week"), ("M", "month"), ("Q", "quarter"), ("Y", "year")]:
        counts = values.dt.to_period(period).value_counts().sort_index()
        if len(counts) <= 60:
            break
    # Days and weeks are labelled by their first day; "2024-03" or "2024Q1" speak for themselves.
    label = (lambda p: str(p.start_time.date())) if period in "DW" else str
    return name, [{"label": label(p), "count": int(count)} for p, count in counts.items()]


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


def find_issues(df: pd.DataFrame, columns: list[dict]) -> list[dict]:
    """List quality problems in plain language, most of them fixable in one click.

    Each issue names the preparation step (`fix`) that would solve it.
    """
    issues = []
    duplicates = int(df.duplicated().sum())
    if duplicates:
        issues.append({
            "kind": "duplicates", "column": None, "count": duplicates, "fix": "drop_duplicates",
            "message": f"{duplicates} rows are exact copies of another row.",
        })
    for info in columns:
        name, rows = info["name"], len(df)
        if info["missing"] == rows:
            issues.append({
                "kind": "empty_column", "column": name, "count": rows, "fix": "drop_column",
                "message": f'"{name}" is completely empty.',
            })
            continue
        if info["missing"]:
            issues.append({
                "kind": "missing", "column": name, "count": info["missing"], "fix": "fill_missing",
                "message": f'"{name}" has {info["missing"]} missing values ({info["missing"] / rows:.0%} of rows).',
            })
        if info["outliers"] and info["role"] == "measure":
            issues.append({
                "kind": "outliers", "column": name, "count": info["outliers"], "fix": "handle_outliers",
                "message": f'"{name}" has {info["outliers"]} unusually high or low values.',
            })
        if info["unique"] == 1:
            issues.append({
                "kind": "constant", "column": name, "count": rows, "fix": "drop_column",
                "message": f'"{name}" has the same value on every row, so it carries no information.',
            })
    return issues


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
