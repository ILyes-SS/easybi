"""Data preparation steps.

A step is a small, named change to the table, stored as plain data:

    {"id": "abc", "type": "fill_missing", "params": {"column": "age", "method": "median"}, "inputs": ["xyz"]}

A list of steps is a "recipe". The prepared table is never stored: it is always
recomputed as raw file + steps, which is what makes undo (drop the last step)
and replay (same steps, new file) trivial.

`inputs` holds the ids of the steps this one reads from, so a recipe can later
become a visual node pipeline. Today every recipe is a straight line.

Each step function below returns (new_table, label). The label says in plain
language what was done; it is shown in the interface.
"""

import pandas as pd

from pybi.profiling import outlier_bounds


def drop_duplicates(df: pd.DataFrame) -> tuple[pd.DataFrame, str]:
    """Keep only the first copy of rows that are exactly identical."""
    return df.drop_duplicates(), "Remove duplicate rows"


def drop_column(df: pd.DataFrame, column: str) -> tuple[pd.DataFrame, str]:
    """Delete a column."""
    return df.drop(columns=column), f'Remove the column "{column}"'


def fill_missing(df: pd.DataFrame, column: str, method: str, value: str | float | None = None) -> tuple[pd.DataFrame, str]:
    """Deal with the empty cells of a column.

    method: "median" or "mean" (numbers), "mode" (most frequent value),
    "constant" (the given `value`) or "drop_rows" (delete those rows).
    """
    if method == "drop_rows":
        return df[df[column].notna()], f'Remove rows where "{column}" is missing'

    if method in ("median", "mean"):
        if not pd.api.types.is_numeric_dtype(df[column]):
            raise ValueError(f'"{column}" is not a number column, so its {method} cannot be computed.')
        # The median/mean is recomputed from the file being processed, so a
        # replayed recipe adapts to next month's data.
        fill, label = getattr(df[column], method)(), f"its {method}"
    elif method == "mode":
        fill, label = df[column].mode().iloc[0], "its most frequent value"
    elif method == "constant" and value is not None:
        fill, label = value, f'"{value}"'
    else:
        raise ValueError(f'"{method}" is not a known way to fill missing values.')
    return df.assign(**{column: df[column].fillna(fill)}), f'Fill missing values in "{column}" with {label}'


def handle_outliers(df: pd.DataFrame, column: str, method: str = "cap", factor: float = 1.5) -> tuple[pd.DataFrame, str]:
    """Deal with unusually high or low values in a number column.

    method: "cap" pulls them back to the nearest normal value, "remove" deletes their rows.
    factor: 1.5 treats every outlier, 3 only the extreme ones (see `outlier_bounds`).
    """
    if not pd.api.types.is_numeric_dtype(df[column]):
        raise ValueError(f'"{column}" is not a number column, so it has no outliers.')
    low, high = outlier_bounds(df[column].dropna(), factor)
    which = "extreme" if factor >= 3 else "unusual"
    if method == "cap":
        return df.assign(**{column: df[column].clip(low, high)}), f'Cap {which} values in "{column}"'
    if method == "remove":
        # Missing values are kept: they are a different problem with its own fix.
        return df[df[column].isna() | df[column].between(low, high)], f'Remove rows with {which} values in "{column}"'
    raise ValueError(f'"{method}" is not a known way to handle outliers.')


# The step types the app understands. To add one: write a function above and list it here.
STEP_TYPES = {
    "drop_duplicates": drop_duplicates,
    "drop_column": drop_column,
    "fill_missing": fill_missing,
    "handle_outliers": handle_outliers,
}


def apply_steps(df: pd.DataFrame, steps: list[dict]) -> tuple[pd.DataFrame, list[dict]]:
    """Apply a recipe to a table.

    Returns the prepared table and a log with one entry per step:
    {id, label, rowsBefore, rowsAfter}.

    Raises ValueError (worded for end users) if a step cannot run on this
    table, for example when a recipe is replayed on a file without the column.
    """
    log = []
    # ponytail: steps run in list order and `inputs` is not read yet, because
    # recipes are linear. When branching pipelines arrive, sort by `inputs` here.
    for number, step in enumerate(steps, start=1):
        function = STEP_TYPES.get(step.get("type"))
        params = step.get("params") or {}
        if function is None:
            raise ValueError(f'Step {number} has an unknown type "{step.get("type")}".')
        column = params.get("column")
        if column is not None and column not in df.columns:
            raise ValueError(f'Step {number} needs the column "{column}", which this data does not have.')
        rows_before = len(df)
        try:
            df, label = function(df, **params)
        except TypeError as error:  # wrong or missing parameter names
            raise ValueError(f"Step {number} is not configured correctly: {error}") from error
        df = df.reset_index(drop=True)
        log.append({"id": step.get("id"), "label": label, "rowsBefore": rows_before, "rowsAfter": len(df)})
    return df, log
