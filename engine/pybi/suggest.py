"""Auto-dashboard: propose indicators and charts from the column roles alone.

Nothing here knows about sales, students or sensors. It only asks "is there a
date? which columns are measures? which are small categories?", which is why
it works on any dataset.
"""

import re

import pandas as pd

from pybi.roles import detect_role

# ponytail: a name-based guess. Adding up prices, grades or temperatures gives a
# meaningless number, so measures whose name looks like a rate or a level are
# averaged and the others summed. Extend the list, or let the user set a
# default calculation per column, if it guesses wrong.
AVERAGED = re.compile(
    r"rate|ratio|percent|%|score|grade|note|rating|satisfaction|temp|average|avg|mean|age|price|prix|level|speed"
    r"|pressure|humidity|vibration|load|power|hours|_c$|_kw$|per_",
    re.IGNORECASE,
)
MAX_KPIS = 4


def default_aggregation(column: str) -> str:
    """"mean" for measures that should not be added up, "sum" otherwise."""
    return "mean" if AVERAGED.search(column) else "sum"


def suggest_widgets(df: pd.DataFrame) -> list[dict]:
    """Return a list of widgets (without id or title) that make a sensible first dashboard.

    At most 4 indicators and 6 charts:
    - indicators: the row count, then the main measures
    - a trend of the main measure over time, if there is a date
    - the main measure compared across the smallest category, and split over time by it
    - the share of rows per category (pie) when a category has few values
    - the spread of the main measure (histogram)
    - the two measures that move together the most (scatter)
    """
    roles = {name: detect_role(df[name]) for name in df.columns}
    measures = [name for name, role in roles.items() if role == "measure"]
    dates = [name for name, role in roles.items() if role == "date"]
    # Categories with 2 to 12 values make readable charts; fewest values first.
    sizes = {name: df[name].nunique() for name, role in roles.items() if role == "category"}
    categories = sorted((name for name, size in sizes.items() if 2 <= size <= 12), key=sizes.get)

    def chart(kind: str, x: str, y: str | None = None, group: str | None = None, agg: str | None = None) -> dict:
        return {"kind": "chart", "chart": kind, "x": x, "y": y, "groupBy": group, "dateUnit": "auto", "color": 0,
                "agg": agg or (default_aggregation(y) if y else "count")}

    widgets = [{"kind": "kpi", "column": None, "agg": "count"}]
    widgets += [{"kind": "kpi", "column": name, "agg": default_aggregation(name)} for name in measures[: MAX_KPIS - 1]]

    main = measures[0] if measures else None
    if dates:
        widgets.append(chart("line", dates[0], main))
    if categories:
        widgets.append(chart("bar", categories[0], main))
    if dates and categories and main:
        widgets.append(chart("area" if default_aggregation(main) == "sum" else "line", dates[0], main, group=categories[0]))
    pie_category = next((name for name in categories[1:] + categories[:1] if sizes[name] <= 6), None)
    if pie_category:
        widgets.append(chart("pie", pie_category))
    if main:
        widgets.append(chart("histogram", main, agg="count"))
    if len(measures) >= 2:
        # The pair of measures with the strongest (positive or negative) correlation.
        correlations = df[measures].corr().abs()
        pairs = [(correlations.loc[a, b], a, b) for i, a in enumerate(measures) for b in measures[i + 1:]]
        strength, a, b = max(pairs, key=lambda pair: 0 if pd.isna(pair[0]) else pair[0])
        widgets.append(chart("scatter", a, b, group=categories[0] if categories and sizes[categories[0]] <= 3 else None, agg="sum"))
    return widgets
