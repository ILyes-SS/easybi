"""Data quality report: what is in each column and what is wrong with it."""

import copy
import difflib
import hashlib
import json
import pickle
import re
import unicodedata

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


MAX_BARS = 1000  # a category column shows at most its 1000 most frequent values (the list scrolls)
TOP_TEXTS = 8  # free text (comments...) only shows its most frequent values


def bar_labels(column: pd.Series) -> tuple[str, pd.Series, list[str]]:
    """Which bar of the column's distribution chart each value falls in.

    Returns (kind, the bar label of each non-missing value, every bar label in chart order).
    `kind` is "values" (one bar per value), "bins" (number ranges) or, for
    dates, the period of each bar. Counting the labels draws the chart
    (`distribution`), and picking the rows of one label shows what a bar
    stands for (`bar_rows`): both always agree.

    - Text: one bar per value, the most frequent first; every value of a
      category (up to `MAX_BARS`), the `TOP_TEXTS` most frequent of free text.
    - Numbers with few distinct values (a rating, a discount rate): one bar per value.
    - Other numbers: 12 ranges. Outliers are gathered into the first and last
      bars ("... and above"); without this, a few huge values would squash
      everything else into a single bar. The box plot shows them instead.
    - Dates: rows per period, the finest period that gives at most 60 bars.
    """
    values = column.dropna()
    kind = detect_type(column)
    if kind == "number" and values.nunique() <= 12:
        return "values", values.map(short), list(dict.fromkeys(short(value) for value in sorted(values.unique())))
    if kind == "number":
        low, high = outlier_bounds(values)
        clipped = values.clip(low, high)
        edges = np.histogram_bin_edges(clipped, bins=12)
        # Same rule as np.histogram: a value on an edge goes to the bar on its right, the last bar includes its end.
        index = np.clip(np.searchsorted(edges, clipped, side="right") - 1, 0, 11)
        names = [f"{short(edges[i])} to {short(edges[i + 1])}" for i in range(12)]
        if values.min() < low:
            names[0] = f"{short(edges[1])} and below"
        if values.max() > high:
            names[-1] = f"{short(edges[-2])} and above"
        return "bins", pd.Series(np.array(names)[index], index=values.index), names
    if kind == "date":
        period = pick_period(values)
        labels = to_period_labels(values, period)
        return period, labels, sorted(labels.unique())
    labels = values.astype(str)
    shown = MAX_BARS if detect_role(column) == "category" else TOP_TEXTS
    return "values", labels, list(labels.value_counts().index[:shown])


def distribution(column: pd.Series) -> tuple[str, list[dict]]:
    """The bars of a column's distribution chart: (kind, [{label, count}]), see `bar_labels`."""
    kind, labels, order = bar_labels(column)
    counts = labels.value_counts()
    return kind, [{"label": label, "count": int(counts.get(label, 0))} for label in order]


def bar_rows(column: pd.Series, label: str | None = None, outliers: bool = False) -> pd.Series:
    """A True/False mask of the rows behind one bar of the chart (`label`), or behind the outliers of a number column."""
    if outliers:
        if detect_type(column) != "number":
            raise ValueError(f'"{column.name}" is not a number column, so it has no outliers.')
        return find_outliers(column.dropna()).reindex(column.index, fill_value=False)
    _, labels, _ = bar_labels(column)
    return (labels == label).reindex(column.index, fill_value=False)


def box_plot(values: pd.Series) -> dict:
    """The numbers of a box plot, and the outliers drawn as dots beyond its whiskers.

    The box holds the middle half of the values (q1 to q3), the whiskers go to
    the lowest and highest values that are not outliers (see `outlier_bounds`).
    """
    low, high = outlier_bounds(values)
    normal = values[values.between(low, high)]
    far = np.unique(values[(values < low) | (values > high)])
    return {
        "q1": float(values.quantile(0.25)), "median": float(values.median()), "q3": float(values.quantile(0.75)),
        "low": float(normal.min()) if len(normal) else low, "high": float(normal.max()) if len(normal) else high,
        # ponytail: at most the 30 lowest and 30 highest distinct outliers are drawn; "outliers" counts them all.
        "outliers": [float(value) for value in (far if len(far) <= 60 else np.concatenate([far[:30], far[-30:]]))],
    }


_remembered: dict = {}  # see `remembered`


def remembered(describe):
    """Remember what `describe` said of a column, so the same column is not described twice.

    A pipeline sends every step's table, and most steps change one column:
    the others are the same as in the step before. And the page asks again
    after each change. The key is the column's name, type and a hash of its
    values, so any change to them (or a new name: roles read it) is a new column.
    """
    def wrapper(column: pd.Series) -> dict:
        # The pickled values: exact (1 and "1" differ), and much faster than pandas' own hashing on small columns.
        key = (describe.__name__, str(column.name), str(column.dtype), hashlib.md5(pickle.dumps(column.to_numpy(), protocol=5)).hexdigest())
        # Read once into a local: another request (routes run in threads) may empty the cache meanwhile.
        description = _remembered.get(key)
        if description is None:
            # ponytail: forget everything when full; an LRU only if the engine serves many workflows at once.
            if len(_remembered) >= 5000:
                _remembered.clear()
            description = _remembered[key] = describe(column)
        return copy.deepcopy(description)  # a copy: the caller may change it
    wrapper.__doc__ = describe.__doc__
    return wrapper


@remembered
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
        info["whole"] = whole_numbers(values)
        info["outliers"] = int(find_outliers(values).sum())
        info["stats"] = {name: float(getattr(values, name)()) for name in ("min", "max", "mean", "median")}
        info["box"] = box_plot(values)
    elif kind == "date":
        info["stats"] = {"min": values.min().isoformat(), "max": values.max().isoformat()}
    info["distributionKind"], info["distribution"] = distribution(column)
    if kind == "text" and info["role"] == "category":
        info["similar"] = similar_values(values)
    return info


def simplified(text: str) -> str:
    """A value as it is compared with the others: no capitals, accents or extra spaces ("  Algérie " -> "algerie")."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return " ".join(text.casefold().split())


def similar_values(values: pd.Series, max_distinct: int = 100) -> list[list[str]]:
    """Groups of values that are probably the same thing written differently, the most frequent first.

    Two values are alike when they are equal once capitals, accents and spaces
    are ignored ("Paris", "paris "), or when they are spelled almost the same
    ("Alger", "Algiers": 80% of their letters match, see difflib). Values that
    differ by their digits ("Store 1", "Store 2"), or where one is part of the
    other ("Male", "Female"), are never grouped.
    """
    counts = values.astype(str).value_counts()
    # ponytail: every pair is compared, so only on columns with few distinct values.
    if not 1 < len(counts) <= max_distinct:
        return []
    groups: list[list[str]] = []
    keys: list[str] = []  # the simplified first value of each group
    for value in counts.index:
        key = simplified(value)
        for group, other in zip(groups, keys):
            alike = key == other
            if not alike and len(key) > 3 and key not in other and other not in key and re.sub(r"\D", "", key) == re.sub(r"\D", "", other):
                matcher = difflib.SequenceMatcher(None, key, other)
                alike = matcher.real_quick_ratio() >= 0.8 and matcher.quick_ratio() >= 0.8 and matcher.ratio() >= 0.8
            if alike:
                group.append(value)
                break
        else:
            groups.append([value])
            keys.append(key)
    return [group for group in groups if len(group) > 1]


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
        for group in info.get("similar", []):
            listed = ", ".join(f'"{value}"' for value in group)
            fixes = [fix(f'Write them all as "{value}"', "replace_values", column=name, find=[other for other in group if other != value], replace=value)
                     for value in group]
            if len({simplified(value) for value in group}) == 1:  # only capitals, accents or spaces differ
                add("similar", name, len(group), f'"{name}" has values that look like the same thing written differently: {listed}.', fixes)
            else:
                # Spelled alike is not proof ("Mali", "Malawi"): the user decides, "apply all" leaves it out.
                add("similar", name, len(group), f'"{name}" has values spelled almost the same: {listed}. Check whether they are the same thing.', fixes)
                issues[-1]["check"] = True
        if info["unique"] == 1 and rows > 1:
            add("constant", name, rows, f'"{name}" has the same value on every row, so it carries no information.',
                remove_column)
    return issues


def whole_numbers(values: pd.Series) -> bool:
    """Whether a number column only holds whole numbers (2, 15, -3), even when it is stored as decimals.

    A column of whole numbers with one empty cell is stored as decimals (2.0, 15.0):
    its type alone cannot tell.
    """
    values = values.dropna()
    return bool(pd.api.types.is_integer_dtype(values) or (values % 1 == 0).all())


@remembered
def summarize_column(column: pd.Series) -> dict:
    """The name, type and role of a column; for numbers, `whole` says whether they are all whole numbers."""
    kind = detect_type(column)
    summary = {"name": str(column.name), "type": kind, "role": detect_role(column)}
    if kind == "number":
        summary["whole"] = whole_numbers(column)
    return summary


def column_summary(df: pd.DataFrame) -> list[dict]:
    """The name, type and role of every column: the light description the interface needs to offer choices."""
    return [summarize_column(df[name]) for name in df.columns]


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
        "rowsWithMissing": int(df.isna().any(axis=1).sum()),
        "missingPercent": round(100 * float(df.isna().sum().sum()) / cells, 1),
        "columns": columns,
        "issues": find_issues(df, columns),
        "preview": to_records(df.head(PREVIEW_ROWS)),
    }
