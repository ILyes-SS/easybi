"""Numbers behind a dashboard: filters, chart series and KPI values.

The interface never computes anything. It sends "widgets" (plain descriptions
of a chart or a KPI card) and receives ready-to-draw numbers:

    {"id": "w1", "kind": "chart", "chart": "bar", "x": "Région", "y": "Revenue", "agg": "sum", "groupBy": null}
    {"id": "w2", "kind": "kpi", "column": "Revenue", "agg": "mean"}
    {"id": "w3", "kind": "kpi", "column": "Région", "agg": "share", "value": "North"}
"""

import pandas as pd

from pybi.profiling import PERIODS, distribution, pick_period, to_period_labels
from pybi.steps import comparable

AGGREGATIONS = ("sum", "mean", "median", "min", "max", "count")
MAX_CATEGORIES = 20  # bars or slices shown for a text column: the biggest ones
MAX_GROUPS = 8  # coloured series when grouping
MAX_POINTS = 2000  # dots in a scatter plot


def apply_filters(df: pd.DataFrame, filters: list[dict]) -> pd.DataFrame:
    """Keep the rows that pass every dashboard filter.

    A filter is {"column", "values": [...]} (keep rows whose value is listed)
    or {"column", "min", "max"} (keep a range; either end may be omitted).
    Dates are compared as text, e.g. min "2024-01-01". Filters on a column the
    data does not have are ignored, so one dashboard-wide filter cannot break
    the widgets.
    """
    for item in filters:
        column = item.get("column")
        if column not in df.columns:
            continue
        values = df[column]
        if "values" in item:
            # Compare as text so "5" from the interface matches the number 5.
            df = df[values.astype(str).isin([str(value) for value in item["values"]])]
            continue
        if pd.api.types.is_datetime64_any_dtype(values):
            low, high = pd.to_datetime(item.get("min")), pd.to_datetime(item.get("max"))
            if pd.notna(high) and high == high.normalize():
                high += pd.Timedelta(days=1, milliseconds=-1)  # "to 2024-03-31" includes that whole day
        else:
            low, high = item.get("min"), item.get("max")
        if low is not None and pd.notna(low):
            df = df[df[column] >= low]
        if high is not None and pd.notna(high):
            df = df[df[column] <= high]
    return df


def require(df: pd.DataFrame, column: str | None, purpose: str, numeric: bool = False) -> pd.Series:
    """Return a column, or fail with a message the user can act on."""
    if not column:
        raise ValueError(f"Choose a column for {purpose}.")
    if column not in df.columns:
        raise ValueError(f'The column "{column}" is no longer in the data.')
    if numeric and not pd.api.types.is_numeric_dtype(df[column]):
        raise ValueError(f'"{column}" is not a number column, so it cannot be used for {purpose}.')
    return df[column]


def clean(numbers) -> list:
    """Numbers as a JSON-safe list (NaN becomes null, numpy types become plain floats)."""
    return [None if pd.isna(number) else round(float(number), 4) for number in numbers]


def kpi_value(df: pd.DataFrame, widget: dict) -> dict:
    """One summary number: an aggregation of a number column, or the row count.

    Two more work on any column: "distinct", the number of different values
    (empty cells left out), and "share", the percentage of all rows (empty
    cells included) where the column holds `value`, e.g. 42.5 for 42.5%.
    """
    agg = widget.get("agg", "count")
    if agg == "count":
        return {"value": len(df)}
    if agg == "distinct":
        return {"value": int(require(df, widget.get("column"), "this indicator").nunique())}
    if agg == "share":
        values = require(df, widget.get("column"), "this indicator")
        wanted = widget.get("value")
        if wanted is None or str(wanted).strip() == "":
            raise ValueError("Choose the value whose share of the rows this indicator shows.")
        # The typed text becomes the kind of value the column holds ("5" -> 5.0 in a number column).
        matches = (values == comparable(values, wanted)).fillna(False)
        return {"value": clean([100 * matches.sum() / len(df)])[0] if len(df) else None}
    values = require(df, widget.get("column"), "this indicator", numeric=True)
    return {"value": clean([values.agg(agg)])[0]}


def grouped_chart(df: pd.DataFrame, widget: dict) -> dict:
    """Bar, line, area and pie charts: one value per x label (and per group, if grouping).

    Returns {"x": [labels], "series": [{"name", "data": [numbers]}], "xIsDate"}.
    """
    agg = widget.get("agg", "sum")
    if agg not in AGGREGATIONS:
        raise ValueError(f'"{agg}" is not a known calculation.')
    x = require(df, widget.get("x"), "the horizontal axis")
    is_date = pd.api.types.is_datetime64_any_dtype(x)
    table = pd.DataFrame({"x": x})
    if is_date:
        unit = widget.get("dateUnit") or "auto"
        valid = x.dropna()
        if valid.empty:
            return {"x": [], "series": [], "xIsDate": True}
        unit = pick_period(valid) if unit not in PERIODS else unit
        table["x"] = to_period_labels(x, unit)
    else:
        table["x"] = x.astype("string")
    # "count" counts rows, so it needs no y column.
    table["y"] = 1 if agg == "count" else require(df, widget.get("y"), "the values", numeric=True)
    name = "Rows" if agg == "count" else widget["y"]
    group = widget.get("groupBy")
    if group:
        table["group"] = require(df, group, "the grouping").astype("string")
    table = table.dropna(subset=["x"] + (["group"] if group else []))
    function = "sum" if agg == "count" else agg

    totals = table.groupby("x")["y"].agg(function)
    if is_date:
        labels = sorted(totals.index)  # time order
    else:
        # ponytail: only the biggest categories are drawn. Add an "Other" bar if hiding the rest misleads.
        labels = list(totals.sort_values(ascending=False).head(MAX_CATEGORIES).index)

    if not group:
        return {"x": labels, "series": [{"name": name, "data": clean(totals.reindex(labels))}], "xIsDate": is_date}

    biggest_groups = table["group"].value_counts().head(MAX_GROUPS).index
    pivot = table[table["group"].isin(biggest_groups)].pivot_table(index="x", columns="group", values="y", aggfunc=function)
    pivot = pivot.reindex(labels)
    if function == "sum":
        pivot = pivot.fillna(0)  # no rows means a total of zero; for an average it means "unknown"
    return {
        "x": labels,
        "series": [{"name": str(column), "data": clean(pivot[column])} for column in pivot.columns],
        "xIsDate": is_date,
    }


def scatter_chart(df: pd.DataFrame, widget: dict) -> dict:
    """Scatter plot: one dot per row. Returns {"series": [{"name", "data": [[x, y], ...]}]}."""
    table = pd.DataFrame({
        "x": require(df, widget.get("x"), "the horizontal axis", numeric=True),
        "y": require(df, widget.get("y"), "the vertical axis", numeric=True),
    })
    group = widget.get("groupBy")
    table["group"] = require(df, group, "the grouping").astype("string") if group else widget["y"]
    table = table.dropna()
    if len(table) > MAX_POINTS:
        # A fixed seed gives the same sample on every refresh, so dots do not jump around.
        table = table.sample(MAX_POINTS, random_state=0)
    biggest_groups = table["group"].value_counts().head(MAX_GROUPS).index
    return {"series": [
        {"name": str(name), "data": table.loc[table["group"] == name, ["x", "y"]].round(4).values.tolist()}
        for name in biggest_groups
    ]}


def histogram_chart(df: pd.DataFrame, widget: dict) -> dict:
    """Histogram: how the values of one number column are spread.

    Uses the same bars as the quality report (`distribution`): one bar
    per value when there are few distinct values, ranges otherwise.
    """
    values = require(df, widget.get("x"), "the values", numeric=True).dropna()
    if values.empty:
        return {"x": [], "series": [], "xIsDate": False}
    _, bars = distribution(values)
    return {
        "x": [bar["label"] for bar in bars],
        "series": [{"name": "Rows", "data": [bar["count"] for bar in bars]}],
        "xIsDate": False,
    }


def box_chart(df: pd.DataFrame, widget: dict) -> dict:
    """Box plot: how a number is spread inside each category.

    Returns {"x": [labels], "boxes": [[lowest, first quarter, median, third quarter, highest]], "name"}.
    """
    x = require(df, widget.get("x"), "the categories").astype("string")
    y = require(df, widget.get("y"), "the values", numeric=True)
    table = pd.DataFrame({"x": x, "y": y}).dropna()
    labels = list(table["x"].value_counts().head(MAX_CATEGORIES).index)  # the categories with the most rows
    spread = table.groupby("x")["y"].quantile([0, 0.25, 0.5, 0.75, 1]).unstack()
    return {"x": labels, "boxes": [clean(spread.loc[label]) for label in labels], "name": widget["y"]}


def widget_data(df: pd.DataFrame, widget: dict) -> dict:
    """Compute what one widget needs to be drawn.

    A widget that cannot be computed returns {"error": message} instead of
    raising, so one broken chart never blanks the whole dashboard.
    """
    try:
        if widget.get("kind") == "kpi":
            return kpi_value(df, widget)
        if widget.get("chart") == "scatter":
            return scatter_chart(df, widget)
        if widget.get("chart") == "boxplot":
            return box_chart(df, widget)
        if widget.get("chart") == "histogram":
            return histogram_chart(df, widget)
        return grouped_chart(df, widget)
    except ValueError as error:
        return {"error": str(error)}


def filter_choices(df: pd.DataFrame) -> dict:
    """What the filter bar can offer for each column, computed on the unfiltered data.

    Text columns with few distinct values list them ({"values": [...]});
    number and date columns give their range ({"min", "max"}). Columns that
    make poor filters (identifiers, free text) are left out.
    """
    choices = {}
    for name in df.columns:
        values = df[name].dropna()
        if values.empty:
            continue
        if pd.api.types.is_datetime64_any_dtype(values):
            choices[name] = {"min": str(values.min().date()), "max": str(values.max().date())}
        elif pd.api.types.is_numeric_dtype(values) and not pd.api.types.is_bool_dtype(values):
            choices[name] = {"min": float(values.min()), "max": float(values.max())}
        elif values.nunique() <= 50:
            choices[name] = {"values": sorted(values.astype(str).unique())}
    return choices


def dashboard_data(df: pd.DataFrame, widgets: list[dict], filters: list[dict]) -> dict:
    """Compute every widget of a dashboard on the filtered data.

    Returns {"rows": rows left after filtering, "totalRows", "results": {widget id: data},
    "filterChoices": see `filter_choices`}.
    """
    filtered = apply_filters(df, filters)
    return {
        "rows": len(filtered),
        "totalRows": len(df),
        "results": {widget["id"]: widget_data(filtered, widget) for widget in widgets},
        "filterChoices": filter_choices(df),
    }
