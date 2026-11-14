"""Data preparation steps.

A step is a small, named change to the table, stored as plain data:

    {"id": "abc", "type": "fill_missing", "params": {"column": "age", "method": "median"}, "inputs": ["xyz"]}

A list of steps is a "recipe". The prepared table is never stored: it is always
recomputed as raw file + steps, which is what makes undo (drop the last step)
and replay (same steps, new file) trivial.

`inputs` holds the id of the step this one reads from (empty = the raw file).
That is what lets the pipeline branch: two steps can read from the same one.
`apply_steps` runs a straight list; `run_pipeline` runs a whole branching
pipeline and reports, step by step, what worked and what failed.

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
        # What the user typed is text: on a number column "0" must become the number 0.
        fill, label = comparable(df[column], value), f'"{value}"'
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


def comparable(column: pd.Series, value) -> object:
    """Turn what the user typed into the kind of value the column holds, so they can be compared."""
    try:
        if pd.api.types.is_bool_dtype(column):
            return str(value).strip().lower() in ("true", "yes", "1")
        if pd.api.types.is_numeric_dtype(column):
            return float(value)
        if pd.api.types.is_datetime64_any_dtype(column):
            return pd.Timestamp(value)
    except (TypeError, ValueError) as error:
        kind = "number" if pd.api.types.is_numeric_dtype(column) else "date"
        raise ValueError(f'"{column.name}" holds {kind}s, and "{value}" is not a {kind}.') from error
    return str(value)


def rename_column(df: pd.DataFrame, column: str, new_name: str) -> tuple[pd.DataFrame, str]:
    """Give a column another name."""
    new_name = str(new_name).strip()
    if not new_name:
        raise ValueError("Type the new name of the column.")
    if new_name != column and new_name in df.columns:
        raise ValueError(f'There is already a column named "{new_name}".')
    return df.rename(columns={column: new_name}), f'Rename "{column}" to "{new_name}"'


# How each filter test reads in a sentence.
FILTER_TESTS = {
    "equals": "is", "not_equals": "is not", "greater": "is greater than", "less": "is less than",
    "contains": "contains", "is_empty": "is empty", "is_not_empty": "is not empty",
}


def filter_rows(df: pd.DataFrame, column: str, operator: str, value: str | float | None = None) -> tuple[pd.DataFrame, str]:
    """Keep only the rows where a column passes a test (see `FILTER_TESTS`)."""
    if operator not in FILTER_TESTS:
        raise ValueError(f'"{operator}" is not a known test.')
    values = df[column]
    label = f'Keep rows where "{column}" {FILTER_TESTS[operator]}'
    if operator == "is_empty":
        return df[values.isna()], label
    if operator == "is_not_empty":
        return df[values.notna()], label
    if value is None or str(value).strip() == "":
        raise ValueError("Type the value to compare with.")
    label = f'{label} "{value}"'
    if operator == "contains":
        # Plain text search, ignoring capitals; missing values never match.
        return df[values.astype("string").str.contains(str(value), case=False, regex=False).fillna(False)], label
    wanted = comparable(values, value)
    if operator == "equals":
        return df[values == wanted], label
    if operator == "not_equals":
        return df[values != wanted], label
    return df[values > wanted if operator == "greater" else values < wanted], label


def sort_rows(df: pd.DataFrame, column: str, descending: bool = False) -> tuple[pd.DataFrame, str]:
    """Order the rows by a column. Rows with a missing value go last."""
    # "stable": rows with the same value keep their previous order.
    return df.sort_values(column, ascending=not descending, kind="stable"), f'Sort by "{column}", {"largest" if descending else "smallest"} first'


def replace_values(df: pd.DataFrame, column: str, find: str | float, replace: str | float) -> tuple[pd.DataFrame, str]:
    """Replace one value of a column by another, e.g. to merge "paris" and "Paris"."""
    values = df[column]
    old, new = comparable(values, find), comparable(values, replace)
    return df.assign(**{column: values.where(values != old, new)}), f'Replace "{find}" with "{replace}" in "{column}"'


# The step types the app understands. To add one: write a function above and list it here.
STEP_TYPES = {
    "drop_duplicates": drop_duplicates,
    "drop_column": drop_column,
    "fill_missing": fill_missing,
    "handle_outliers": handle_outliers,
    "rename_column": rename_column,
    "filter_rows": filter_rows,
    "sort_rows": sort_rows,
    "replace_values": replace_values,
}

SOURCE = "source"  # the id that stands for the raw file in a pipeline


def run_step(df: pd.DataFrame, step: dict, name: str) -> tuple[pd.DataFrame, str]:
    """Run one step. `name` ("Step 2", "This step") starts the error messages.

    Raises ValueError (worded for end users) if the step cannot run on this table.
    """
    function = STEP_TYPES.get(step.get("type"))
    params = step.get("params") or {}
    if function is None:
        raise ValueError(f'{name} has an unknown type "{step.get("type")}".')
    column = params.get("column")
    if column is not None and column not in df.columns:
        raise ValueError(f'{name} needs the column "{column}", which this data does not have.')
    try:
        df, label = function(df, **params)
    except TypeError as error:  # wrong or missing parameter names
        raise ValueError(f"{name} is missing some of its settings. Open it and fill them in.") from error
    return df.reset_index(drop=True), label


def apply_steps(df: pd.DataFrame, steps: list[dict]) -> tuple[pd.DataFrame, list[dict]]:
    """Apply a straight list of steps to a table, in list order (`inputs` is not read).

    Returns the prepared table and a log with one entry per step:
    {id, label, rowsBefore, rowsAfter}.

    Raises ValueError (worded for end users) if a step cannot run on this
    table, for example when a recipe is replayed on a file without the column.
    """
    log = []
    for number, step in enumerate(steps, start=1):
        rows_before = len(df)
        df, label = run_step(df, step, f"Step {number}")
        log.append({"id": step.get("id"), "label": label, "rowsBefore": rows_before, "rowsAfter": len(df)})
    return df, log


def run_pipeline(df: pd.DataFrame, steps: list[dict]) -> tuple[dict[str, pd.DataFrame], list[dict]]:
    """Run a whole pipeline, which may branch, without stopping at the first failure.

    Each step reads the table produced by the step named in its `inputs`
    (or the raw file when `inputs` is empty).

    Returns (tables, results):
    - tables: {step id: the table it produced}, plus the raw file under `SOURCE`.
      Steps that did not succeed are absent.
    - results: one entry per step, in the same order as `steps`:
      {id, status, label, error, rowsBefore, rowsAfter} where status is "ok",
      "error" (this step failed, see `error`) or "skipped" (it could not run).
    """
    # ponytail: every intermediate table is kept in memory until the end.
    # Fine for files of a few MB; free a table once its last reader ran if it matters.
    tables = {SOURCE: df}
    results: dict[str, dict] = {}

    def record(step: dict, status: str, **details) -> None:
        results[step["id"]] = {"id": step["id"], "status": status, "label": None, "error": None, "rowsBefore": None, "rowsAfter": None, **details}

    waiting = list(steps)
    while waiting:
        later = []
        for step in waiting:
            parent = (step.get("inputs") or [SOURCE])[0]
            if parent in tables:
                before = tables[parent]
                try:
                    tables[step["id"]], label = run_step(before, step, "This step")
                    record(step, "ok", label=label, rowsBefore=len(before), rowsAfter=len(tables[step["id"]]))
                except ValueError as error:
                    record(step, "error", error=str(error), rowsBefore=len(before))
            elif parent in results:  # the step it reads from failed or was skipped
                record(step, "skipped", error="An earlier step failed, so this one did not run.")
            else:
                later.append(step)  # its parent comes later in the list: try again on the next pass
        if len(later) == len(waiting):  # nothing moved: these read from a step that does not exist, or from each other
            for step in later:
                record(step, "skipped", error="This step is not connected to the data.")
            break
        waiting = later
    return tables, [results[step["id"]] for step in steps]
