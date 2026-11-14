"""Forecasting: continue a measure into the future, with an honest uncertainty range."""

import warnings

import pandas as pd
from statsmodels.tsa.exponential_smoothing.ets import ETSModel

from pybi.profiling import PERIODS, short
from pybi.suggest import default_aggregation

MIN_POINTS = 12  # history needed before a forecast means anything
# How many periods make one repeating cycle, and how far ahead to look by default.
SEASON = {"month": 12, "quarter": 4, "week": 52, "day": 7}
HORIZON = {"month": 6, "quarter": 4, "week": 8, "day": 14}
INTERVAL = 0.8  # the range should contain the real value about 8 times out of 10


def to_series(df: pd.DataFrame, date: str, value: str, agg: str) -> tuple[pd.Series, str]:
    """Turn rows into one number per period, choosing the period automatically.

    The coarsest period (month, then week, then day) that still gives at least
    12 points is used: coarse periods are less noisy and easier to read.
    Periods with no rows count as 0 for sums and are interpolated for averages.
    """
    for name, column, numeric in [(date, date, False), (value, value, True)]:
        if column not in df.columns:
            raise ValueError(f'The column "{name}" is not in this data.')
    if not pd.api.types.is_datetime64_any_dtype(df[date]):
        raise ValueError(f'"{date}" is not a date column.')
    if not pd.api.types.is_numeric_dtype(df[value]):
        raise ValueError(f'"{value}" is not a number column.')
    if agg not in ("sum", "mean"):
        raise ValueError("A forecast can follow a total (sum) or an average (mean).")

    rows = df[[date, value]].dropna()
    for period in ("month", "week", "day"):
        periods = rows[date].dt.to_period(PERIODS[period])
        series = rows.groupby(periods)[value].agg(agg)
        if len(series) >= MIN_POINTS:
            break
    else:
        raise ValueError(f"A forecast needs at least {MIN_POINTS} days of history; this data covers {len(series)}.")

    # The last period is usually incomplete (the export was made mid-month):
    # it would look like a sudden drop. Leave it out when it has much less data than usual.
    counts = rows.groupby(periods)[value].size()
    if agg == "sum" and len(series) > MIN_POINTS and counts.iloc[-1] < 0.5 * counts.iloc[:-1].median():
        series = series.iloc[:-1]

    full = pd.period_range(series.index.min(), series.index.max(), freq=PERIODS[period])
    series = series.reindex(full)
    series = series.fillna(0) if agg == "sum" else series.interpolate()
    return series.astype(float), period


def label(period: pd.Period, unit: str) -> str:
    """Same labels as the charts: "2024-03" for a month, the first day for weeks and days."""
    return str(period.start_time.date()) if unit in ("day", "week") else str(period)


def forecast(df: pd.DataFrame, date: str, value: str, agg: str = "auto", horizon: int | None = None) -> dict:
    """Forecast the next periods of a measure.

    `agg` says what is followed over time: the "sum" per period (sales), the
    "mean" per period (a temperature), or "auto" to guess from the column
    name like the auto-dashboard does.

    Method: exponential smoothing (ETS) with a trend, plus a repeating cycle
    (yearly for months, weekly for days) when the history covers at least two
    cycles. It gives recent periods more weight than old ones.

    Returns {period, history: [{label, value}], forecast: [{label, value, low, high}],
    explanation: [sentences]}. `low`-`high` is the 80% uncertainty range.

    Raises ValueError with a message for end users when a forecast is not possible.
    """
    if agg == "auto":
        agg = default_aggregation(value)
    series, period = to_series(df, date, value, agg)
    horizon = max(1, min(int(horizon or HORIZON[period]), 60))
    season = SEASON[period]
    seasonal = len(series) >= 2 * season  # a cycle must be seen twice before it can be trusted
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # statsmodels is chatty about convergence on short series
        model = ETSModel(
            pd.Series(series.to_numpy()),  # plain numbers: positions are simpler than period arithmetic
            error="add", trend="add", damped_trend=True,
            seasonal="add" if seasonal else None, seasonal_periods=season if seasonal else None,
        ).fit(disp=False)
        ahead = model.get_prediction(start=len(series), end=len(series) + horizon - 1).summary_frame(alpha=1 - INTERVAL)

    future = pd.period_range(series.index[-1] + 1, periods=horizon, freq=PERIODS[period])
    never_negative = series.min() >= 0  # sales or counts cannot go below zero, so neither should their forecast
    points = []
    for when, (_, row) in zip(future, ahead.iterrows()):
        low, mid, high = float(row["pi_lower"]), float(row["mean"]), float(row["pi_upper"])
        if never_negative:
            low, mid = max(low, 0.0), max(mid, 0.0)
        points.append({"label": label(when, period), "value": round(mid, 2), "low": round(low, 2), "high": round(high, 2)})

    first, last = points[0], points[-1]
    recent = series.iloc[-min(len(series), season if seasonal else 3):].mean()
    expected = sum(point["value"] for point in points) / len(points)
    change = (expected - recent) / abs(recent) if recent else 0.0
    direction = "about the same as" if abs(change) < 0.05 else f"{abs(change):.0%} {'higher' if change > 0 else 'lower'} than"
    what = "total" if agg == "sum" else "average"
    explanation = [
        f'Based on {len(series)} {period}s of history, the {what} "{value}" for the next {period} ({first["label"]}) is expected '
        f'to be about {short(first["value"])}, most likely between {short(first["low"])} and {short(first["high"])}.',
        f"Over the next {horizon} {period}s it should be {direction} the recent level.",
        ("The forecast repeats the " + ("yearly" if period == "month" else "weekly" if period == "day" else "seasonal")
         + " pattern found in the history.") if seasonal
        else "There is not enough history to detect a repeating cycle, so only the level and the trend are used.",
        # Only claim that the range widens when it does: with a stable series it stays about the same.
        ("The range widens the further ahead you look" if last["high"] - last["low"] > 1.05 * (first["high"] - first["low"])
         else "The range stays about as wide over the whole forecast")
        + f" ({short(last['low'])} to {short(last['high'])} for {last['label']}). "
        "It should contain the real value about 8 times out of 10, and it assumes the future behaves like the past.",
    ]
    return {
        "period": period,
        "agg": agg,
        "history": [{"label": label(when, period), "value": round(float(number), 2)} for when, number in series.items()],
        "forecast": points,
        "explanation": explanation,
    }
