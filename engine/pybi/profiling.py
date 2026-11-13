"""Data quality report: what is in each column and what is wrong with it."""

import json

import numpy as np
import pandas as pd

from pybi.roles import detect_role, detect_type

PREVIEW_ROWS = 100


def to_records(df: pd.DataFrame) -> list[dict]:
    """Convert rows to JSON-safe dicts (NaN becomes null, dates become ISO text)."""
    return json.loads(df.to_json(orient="records", date_format="iso"))


def find_outliers(values: pd.Series) -> pd.Series:
    """Return a True/False mask of outliers using the IQR rule.

    A value is an outlier when it lies more than 1.5 x IQR outside the middle
    50% of the data (the same rule a box plot uses). It needs no assumption
    about the distribution, unlike the z-score.
    """
    q1, q3 = values.quantile(0.25), values.quantile(0.75)
    margin = 1.5 * (q3 - q1)
    return (values < q1 - margin) | (values > q3 + margin)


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
    }
    if values.empty:
        return info

    if kind == "number":
        info["outliers"] = int(find_outliers(values).sum())
        info["stats"] = {name: float(getattr(values, name)()) for name in ("min", "max", "mean", "median")}
        counts, edges = np.histogram(values, bins=10)
        info["distribution"] = [
            {"label": f"{edges[i]:.4g} to {edges[i + 1]:.4g}", "count": int(counts[i])} for i in range(len(counts))
        ]
    elif kind == "date":
        info["stats"] = {"min": values.min().isoformat(), "max": values.max().isoformat()}
        per_month = values.dt.to_period("M").value_counts().sort_index()
        info["distribution"] = [{"label": str(month), "count": int(count)} for month, count in per_month.items()]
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
