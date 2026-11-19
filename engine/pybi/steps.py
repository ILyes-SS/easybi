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

import sqlite3
import time

import numpy as np
import pandas as pd

from pybi.io import convert_column, parse_dates, parse_numbers
from pybi.profiling import outlier_bounds, short, table_preview

SQL_SECONDS = 10  # a query that runs longer than this is stopped
MAX_JOIN_GROWTH = 20  # a join that multiplies the rows by more than this is almost always a wrong key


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


def passes(values: pd.Series, operator: str, value: str | float | None = None) -> pd.Series:
    """Which cells of a column pass a test (see `FILTER_TESTS`), as True/False per row."""
    if operator not in FILTER_TESTS:
        raise ValueError(f'"{operator}" is not a known test.')
    if operator == "is_empty":
        return values.isna()
    if operator == "is_not_empty":
        return values.notna()
    if value is None or str(value).strip() == "":
        raise ValueError("Type the value to compare with.")
    if operator == "contains":
        # Plain text search, ignoring capitals; missing values never match.
        return values.astype("string").str.contains(str(value), case=False, regex=False).fillna(False).astype(bool)
    wanted = comparable(values, value)
    if operator == "equals":
        return values == wanted
    if operator == "not_equals":
        return values != wanted
    return values > wanted if operator == "greater" else values < wanted


def test_label(column: str, operator: str, value) -> str:
    """A test in a sentence: '"Age" is less than "18"'."""
    label = f'"{column}" {FILTER_TESTS[operator]}'
    return label if operator in ("is_empty", "is_not_empty") else f'{label} "{value}"'


def filter_rows(df: pd.DataFrame, column: str, operator: str, value: str | float | None = None) -> tuple[pd.DataFrame, str]:
    """Keep only the rows where a column passes a test (see `FILTER_TESTS`)."""
    return df[passes(df[column], operator, value)], f"Keep rows where {test_label(column, operator, value)}"


# What `replace_if` can put in the cells, and how it reads in a sentence.
REPLACE_WITH = {
    "mean": "the average", "median": "the median", "mode": "the most frequent value",
    "min": "the smallest value", "max": "the largest value", "empty": "nothing (an empty cell)",
}


def replace_if(df: pd.DataFrame, column: str, operator: str, value: str | float | None = None, by: str = "mean",
               new_value: str | float | None = None, where: str | None = None) -> tuple[pd.DataFrame, str]:
    """Replace the cells of `column` on the rows that pass a test, by a value or a calculation.

    The test is on `where` (default: `column` itself), e.g. "Age" less than 18.
    `by`: a key of `REPLACE_WITH`, or "constant" for `new_value`. A calculation is
    made on the other rows only: the average age of the people 18 or older, not
    one dragged down by the values being replaced.
    """
    where = where or column
    if where not in df.columns:
        raise ValueError(f'This step needs the column "{where}", which this data does not have.')
    values = df[column]
    hit = passes(df[where], operator, value)
    rest = values[~hit].dropna()
    if by == "constant":
        if new_value is None or str(new_value).strip() == "":
            raise ValueError("Type the value to put in those cells.")
        new, said = comparable(values, new_value), f'"{new_value}"'
    elif by == "empty":
        new, said = None, REPLACE_WITH[by]
    elif by in REPLACE_WITH:
        if by != "mode" and not pd.api.types.is_numeric_dtype(values):
            raise ValueError(f'"{column}" is not a number column, so its {REPLACE_WITH[by].removeprefix("the ")} cannot be computed.')
        if rest.empty:
            raise ValueError(f"Every row passes the test {test_label(where, operator, value)}: no other row is left to compute {REPLACE_WITH[by]} from.")
        new = rest.mode().iloc[0] if by == "mode" else getattr(rest, by)()
        said = f"{REPLACE_WITH[by]} of the other rows ({short(new) if by != 'mode' else new})"
    else:
        raise ValueError(f'"{by}" is not a known way to replace values.')
    # A whole-number column would otherwise refuse an average like 31.4: it becomes decimals.
    result = values.astype(float) if new is not None and isinstance(new, float) and pd.api.types.is_integer_dtype(values) else values
    return df.assign(**{column: result.mask(hit, new)}), f'Replace "{column}" with {said} where {test_label(where, operator, value)}'


def sort_rows(df: pd.DataFrame, column: str, descending: bool = False, then_by: list[dict] | None = None) -> tuple[pd.DataFrame, str]:
    """Order the rows by a column. Rows with a missing value go last.

    `then_by`: more columns, [{column, descending}], that order the rows whose
    earlier columns are equal (by region, then by amount within each region).
    """
    keys = [{"column": column, "descending": descending}] + [{"descending": descending, **key} for key in then_by or []]
    # "stable": rows equal on every column keep their previous order.
    result = df.sort_values([key["column"] for key in keys], ascending=[not key["descending"] for key in keys], kind="stable")
    return result, "Sort by " + ", then ".join(f'"{key["column"]}", {"largest" if key["descending"] else "smallest"} first' for key in keys)


def replace_values(df: pd.DataFrame, column: str, find: str | float | list, replace: str | float) -> tuple[pd.DataFrame, str]:
    """Replace one value of a column by another, e.g. to merge "paris" and "Paris".

    `find` may be a list: each of its values is replaced (the fix for values that look alike).
    """
    values = df[column]
    found = find if isinstance(find, list) else [find]
    new = comparable(values, replace)
    # An empty cell compares as "unknown", which `isin` never matches: it stays empty.
    matches = values.isin([comparable(values, value) for value in found])
    listed = ", ".join(f'"{value}"' for value in found)
    return df.assign(**{column: values.where(~matches, new)}), f'Replace {listed} with "{replace}" in "{column}"'


def edit_table(df: pd.DataFrame, edits: list[dict] | None = None) -> tuple[pd.DataFrame, str]:
    """Changes made by hand on the table preview, in order: one node holds them all.

    An edit is one of:
        {"action": "set_cell", "row": 3, "column": "Age", "value": "21"}  ("" empties the cell)
        {"action": "delete_row", "row": 3}
        {"action": "add_row", "row": 3}  (an empty row, put at that place: 0 = on top)
        {"action": "delete_column", "column": "Age"}
        {"action": "add_column", "column": "Note", "value": ""}  (every row gets the value)

    `row` is a position in the table as the edits before it left it.
    ponytail: rows are known by their position, so an edit lands on another row if a step
    before this one changes the order or the number of rows. Key rows on an id column if that matters.
    """
    def position(edit: dict, end: int) -> int:
        row = edit.get("row")
        if not isinstance(row, int) or not 0 <= row <= end:
            raise ValueError(f"Row {row if row is None else row + 1} is not in this data any more: remove that edit.")
        return row

    def column_of(edit: dict) -> str:
        if edit.get("column") not in df.columns:
            raise ValueError(f'The column "{edit.get("column")}" is not in this data any more: remove that edit.')
        return edit["column"]

    edits = edits or []
    for edit in edits:
        action = edit.get("action")
        if action == "set_cell":
            row, column = position(edit, len(df) - 1), column_of(edit)
            values = df[column]
            typed = edit.get("value")
            new = None if typed is None or str(typed) == "" else comparable(values, typed)
            # A whole-number or yes/no column cannot hold an empty cell or a decimal as it is.
            if pd.api.types.is_bool_dtype(values) and new is None:
                values = values.astype(object)
            elif pd.api.types.is_integer_dtype(values) and (new is None or not float(new).is_integer()):
                values = values.astype(float)
            values = values.copy()
            values.iloc[row] = new
            df = df.assign(**{column: values})
        elif action == "delete_row":
            df = df.drop(index=df.index[position(edit, len(df) - 1)])
        elif action == "add_row":
            row = position(edit, len(df))
            # A new label, so the rows already there keep theirs (see `changed_rows`).
            label = (df.index.max() + 1) if len(df) else 0
            empty = pd.DataFrame({name: [None] for name in df.columns}, index=[label]).astype(
                {name: (float if pd.api.types.is_integer_dtype(df[name]) else object) for name in df.columns if not pd.api.types.is_float_dtype(df[name])})
            df = pd.concat([df.iloc[:row], empty, df.iloc[row:]])
        elif action == "delete_column":
            df = df.drop(columns=column_of(edit))
        elif action == "add_column":
            name = str(edit.get("column") or "").strip()
            if not name:
                raise ValueError("Type the name of the new column.")
            if name in df.columns:
                raise ValueError(f'There is already a column named "{name}".')
            typed = edit.get("value")
            df = df.assign(**{name: None if typed is None or str(typed) == "" else typed})
        else:
            raise ValueError(f'"{action}" is not a known edit.')
    return df, f"Edit the table by hand ({len(edits)} change{'' if len(edits) == 1 else 's'})"


def change_type(df: pd.DataFrame, column: str, to: str) -> tuple[pd.DataFrame, str]:
    """Read a column as another kind of value: "number", "date" or "text".

    For columns the import got wrong, e.g. amounts left as text because of a
    few odd cells. Values that cannot be read become empty, and the label says how many.
    """
    values = df[column]
    if to == "text":
        return df.assign(**{column: values.astype("string")}), f'Read "{column}" as text'
    if to not in ("number", "date"):
        raise ValueError(f'"{to}" is not a known kind of value.')
    if to == "number" and pd.api.types.is_numeric_dtype(values) or to == "date" and pd.api.types.is_datetime64_any_dtype(values):
        return df, f'"{column}" already holds {to}s'
    text = values.dropna().astype("string").str.strip()
    parsed = (parse_numbers(text) if to == "number" else parse_dates(text)).reindex(values.index)
    lost = int(parsed.isna().sum() - values.isna().sum())
    if len(text) and lost == len(text):
        raise ValueError(f'No value of "{column}" can be read as a {to}.')
    note = f" ({lost} values could not be read and are now empty)" if lost else ""
    return df.assign(**{column: parsed}), f'Read "{column}" as a {to}{note}'


OPERATORS = {"add": "+", "subtract": "-", "multiply": "×", "divide": "÷"}  # applied from left to right
ROW_FUNCTIONS = {"average": "mean", "min": "min", "max": "max"}  # one value from all the columns of a row


def compute_column(df: pd.DataFrame, new_name: str, operator: str, columns: list[str] | None = None, left: str | None = None,
                   right: str | None = None, value: str | float | None = None, separator: str | None = None) -> tuple[pd.DataFrame, str]:
    """Feature engineering: a new column computed from one or more columns.

    operator: "add", "subtract", "multiply", "divide" (in the order of `columns`,
    or one column with the fixed number `value`), "average", "min", "max", or
    "concat" (the columns as text, joined with `separator`).
    Examples: margin = revenue - cost, price_with_tax = price × 1.2,
    mean_grade = average of three grades, full_name = first + " " + last.

    `left` and `right` are the first two columns, as saved by older versions.
    """
    new_name = str(new_name or "").strip()
    if not new_name:
        raise ValueError("Type the name of the new column.")
    names = [name for name in (columns if columns is not None else [left, right]) if name]
    if not names:
        raise ValueError("Choose the columns to compute from.")
    for name in names:
        if name not in df.columns:
            raise ValueError(f'This data has no column "{name}".')
    listed = ", ".join(f'"{name}"' for name in names)

    if operator == "concat":
        # Empty cells count as empty text; a row with nothing at all stays empty.
        text = df[names].astype("string")
        joined = text.fillna("").agg(str(separator if separator is not None else " ").join, axis=1).astype("string")
        return df.assign(**{new_name: joined.where(text.notna().any(axis=1))}), f'New column "{new_name}": {listed} joined'

    if operator not in OPERATORS and operator not in ROW_FUNCTIONS:
        raise ValueError(f'"{operator}" is not a known operation.')
    for name in names:
        if not pd.api.types.is_numeric_dtype(df[name]):
            raise ValueError(f'"{name}" is not a number column, so it cannot be used in a calculation.')

    if operator in ROW_FUNCTIONS:
        result = getattr(df[names], ROW_FUNCTIONS[operator])(axis=1)  # empty cells are skipped
        return df.assign(**{new_name: result}), f'New column "{new_name}" = {operator} of {listed}'

    method = {"add": "add", "subtract": "sub", "multiply": "mul", "divide": "div"}[operator]
    result, shown = df[names[0]], f'"{names[0]}"'
    others: list = [df[name] for name in names[1:]]
    if not others:
        try:
            others = [float(value)]
        except (TypeError, ValueError) as error:
            raise ValueError("Choose a second column, or type a number.") from error
        shown += f" {OPERATORS[operator]} {value}"
    else:
        shown = f" {OPERATORS[operator]} ".join(f'"{name}"' for name in names)
    for other in others:
        result = getattr(result, method)(other)
    result = result.replace([np.inf, -np.inf], np.nan)  # dividing by zero has no answer: leave the cell empty
    return df.assign(**{new_name: result}), f'New column "{new_name}" = {shown}'


DATE_PARTS = {
    "year": lambda dates: dates.dt.year,
    "quarter": lambda dates: "Q" + dates.dt.quarter.astype("Int64").astype("string"),
    "month": lambda dates: dates.dt.month,
    "month_name": lambda dates: dates.dt.month_name(),
    "weekday": lambda dates: dates.dt.day_name(),
    "day": lambda dates: dates.dt.day,
    "hour": lambda dates: dates.dt.hour,
}


def date_part(df: pd.DataFrame, column: str, part: str) -> tuple[pd.DataFrame, str]:
    """Feature engineering: a new column holding one part of a date (its year, its weekday...)."""
    if not pd.api.types.is_datetime64_any_dtype(df[column]):
        raise ValueError(f'"{column}" is not a date column.')
    if part not in DATE_PARTS:
        raise ValueError(f'"{part}" is not a known part of a date.')
    new_name = f"{column} ({part.replace('_', ' ')})"
    return df.assign(**{new_name: DATE_PARTS[part](df[column])}), f'New column "{new_name}"'


def bin_numbers(df: pd.DataFrame, column: str, bins: int = 4) -> tuple[pd.DataFrame, str]:
    """Feature engineering: a new category column that sorts a number into groups of equal size (low ... high)."""
    if not pd.api.types.is_numeric_dtype(df[column]):
        raise ValueError(f'"{column}" is not a number column.')
    # duplicates="drop": when many rows share a value, fewer groups come out instead of an error.
    groups = pd.qcut(df[column], int(bins), duplicates="drop")
    labels = groups.map(lambda group: f"{short(group.left)} to {short(group.right)}", na_action="ignore").astype("string")
    new_name = f"{column} (group)"
    return df.assign(**{new_name: labels}), f'New column "{new_name}": "{column}" in {groups.cat.categories.size} groups'


def only_reading(action: int, *_details) -> int:
    """SQLite asks this before each operation of a query: reading is allowed, everything else is refused.

    This is what stops a query from changing anything or from touching files
    on the computer (ATTACH DATABASE, PRAGMA...).
    """
    allowed = (sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE)
    return sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY


def sql_query(df: pd.DataFrame, query: str) -> tuple[pd.DataFrame, str]:
    """Replace the table by the result of a SQL SELECT. The incoming table is called `data`.

    Example: SELECT "Région", SUM("Chiffre d'affaires") AS total FROM data GROUP BY 1

    The query runs in a throwaway in-memory SQLite database (part of Python),
    limited to reading (`only_reading`) and to `SQL_SECONDS` seconds.
    """
    query = str(query or "").strip().rstrip(";")
    if not query:
        raise ValueError("Type a query, for example: SELECT * FROM data")
    connection = sqlite3.connect(":memory:")
    try:
        df.to_sql("data", connection, index=False)
        connection.set_authorizer(only_reading)  # set after the table is loaded, which needs to write
        deadline = time.monotonic() + SQL_SECONDS
        connection.set_progress_handler(lambda: time.monotonic() > deadline, 10_000)  # returning True stops the query
        result = pd.read_sql_query(query, connection)
    except (sqlite3.Error, pd.errors.DatabaseError) as error:
        reason = "it took too long" if "interrupted" in str(error) else str(error).split(": ", 1)[-1]
        raise ValueError(f"The query could not run: {reason}") from error
    finally:
        connection.close()
    if not result.columns.is_unique:
        raise ValueError("Two columns of the result have the same name. Rename one with AS.")
    # SQLite has no date type: dates travelled as text. Read them (and numbers) back like at import.
    result = result.apply(convert_column)
    return result, "SQL query"


# How the rows of the two tables of a join relate: pandas checks it (`validate`), and says when the keys do not fit.
RELATIONS = {"one_to_one": ("1:1", "one to one"), "one_to_many": ("1:m", "one to many"),
             "many_to_one": ("m:1", "many to one"), "many_to_many": ("m:m", "many to many")}
JOIN_KINDS = ("left", "inner", "right", "outer")
MAX_JOIN_ROWS = 1_000_000  # even a many-to-many join stops here: beyond, the browser and the engine would choke


def merge(df: pd.DataFrame, other: pd.DataFrame, other_name: str, how: str = "append", on: str | None = None,
          right_on: str | None = None, kind: str = "left", relation: str | None = None) -> tuple[pd.DataFrame, str]:
    """Combine the table with another one (`other`, see `run_step`).

    how="append": put the other table's rows under this one (same columns expected).
    how="join": add the other table's columns to the rows that share a key:
    `on` is the key column here, `right_on` the key column there (same name by default).
    kind="left" keeps every row of this table, "inner" only the rows found in both,
    "right" every row of the other table, "outer" every row of both.
    relation: see `RELATIONS`, e.g. "many_to_one" when many rows here share one row
    there (orders and their customer). Without it (older steps), a join that copies
    rows more than `MAX_JOIN_GROWTH` times is refused as a probable wrong key.
    """
    if how == "append":
        return pd.concat([df, other], ignore_index=True), f'Add the rows of "{other_name}"'
    if how != "join" or kind not in JOIN_KINDS or (relation is not None and relation not in RELATIONS):
        raise ValueError("This way of merging is not known.")
    right_on = right_on or on
    if not on or on not in df.columns:
        raise ValueError("Choose the column that identifies a row in this data.")
    if right_on not in other.columns:
        raise ValueError(f'"{other_name}" has no column "{right_on}". Type the name of its matching column.')
    validate, relation_name = RELATIONS.get(relation, (None, None))
    if validate == "m:m" or validate is None:
        # A many-to-many join can blow up: count the rows it would make before making them.
        counts = df[on].value_counts().to_frame("here").join(other[right_on].value_counts().rename("there"), how="inner")
        if int((counts["here"] * counts["there"]).sum()) > MAX_JOIN_ROWS:
            raise ValueError(f'Matching "{on}" with "{right_on}" would make more than {MAX_JOIN_ROWS:,} rows. Pick a column that identifies one row.')
    try:
        # Columns present on both sides keep their name here and get " (2)" for the other table.
        result = df.merge(other, how=kind, left_on=on, right_on=right_on, suffixes=("", " (2)"), validate=validate)
    except pd.errors.MergeError as error:  # a subclass of ValueError: the relation chosen does not fit the keys
        side = f'"{on}" is repeated in this data' if "left" in str(error) else f'"{right_on}" is repeated in "{other_name}"'
        raise ValueError(f'{side}, so the rows are not related {relation_name}. Choose "many to many", or another key.') from error
    except ValueError as error:  # e.g. numbers on one side and text on the other
        raise ValueError(f'"{on}" and "{right_on}" do not hold the same kind of values, so rows cannot be matched.') from error
    if validate is None and len(result) > MAX_JOIN_GROWTH * max(len(df), 1):
        raise ValueError(f'"{right_on}" is repeated many times in "{other_name}": each row would be copied dozens of times. Pick a column that identifies one row.')
    if len(result) > MAX_JOIN_ROWS:
        raise ValueError(f"This join makes more than {MAX_JOIN_ROWS:,} rows. Pick a column that identifies one row.")
    return result, f'Add the columns of "{other_name}" where "{on}" matches' + (f" ({relation_name})" if relation_name else "")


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
    "replace_if": replace_if,
    "edit_table": edit_table,
    "change_type": change_type,
    "compute_column": compute_column,
    "date_part": date_part,
    "bin_numbers": bin_numbers,
    "sql_query": sql_query,
    "merge": merge,
}

SOURCE = "source"  # the id that stands for the raw file in a pipeline
FILE = "file"  # the type of the steps that bring another uploaded file into the pipeline (see `run_step`)


def run_step(df: pd.DataFrame, step: dict, name: str, sources: dict | None = None, keep_index: bool = False) -> tuple[pd.DataFrame, str, int]:
    """Run one step. `name` ("Step 2", "This step") starts the error messages.

    Returns (new table, label, number of rows whose values it changed: see `changed_rows`).
    With `keep_index`, the rows of the new table keep the index of the row of `df` they come from.

    A step with a `column` can also do the same to more columns, listed in
    `also_columns`: it then runs once per entry, one after the other. An entry
    is a column name (same settings), or its own settings: {"column": "b",
    "method": "mean"}, the settings it leaves out being the step's. An entry
    may name the step's own column again: a second value to replace in it.
    A sort is the exception: its entries are the columns that order rows that
    are equal so far (see `sort_rows`), in one sort.

    `sources` holds the other tables a "merge" step can read:
    {"<dataset id>@<step id>": (table, display name)}, and the files of "file" steps:
    {"file:<storage key>": (table, file name)}.

    Raises ValueError (worded for end users) if the step cannot run on this table.
    """
    params = dict(step.get("params") or {})
    if step.get("type") == FILE:
        # A file node: its table is another uploaded file, sent along like the tables of merges.
        # What comes in is not used: a file node is where a branch of the workflow starts.
        key = f'file:{params.get("file", "")}'
        if key not in (sources or {}):
            raise ValueError("Upload a file in this node.")
        table, file_name = sources[key]
        return table.copy(), file_name, 0
    function = STEP_TYPES.get(step.get("type"))
    if function is None:
        raise ValueError(f'{name} has an unknown type "{step.get("type")}".')
    column = params.get("column")
    also = [entry if isinstance(entry, dict) else {"column": entry} for entry in params.pop("also_columns", None) or []]
    if function is sort_rows and also:
        params["then_by"], also = also, []
    for needed in ([column] if column is not None else []) + [entry.get("column") for entry in also + params.get("then_by", [])]:
        if needed not in df.columns:
            raise ValueError(f'{name} needs the column "{needed}", which this data does not have.')
    if function is merge:
        # The step names the other table; the caller of the engine sent it along (see api/main.py).
        key = f'{params.pop("dataset", "")}@{params.pop("step", "")}'
        if key not in (sources or {}):
            raise ValueError("Choose the data to merge with.")
        params["other"], params["other_name"] = sources[key]
    try:
        result, label = function(df, **params)
        for entry in also:
            result, _ = function(result, **{**params, **entry})
    except TypeError as error:  # wrong or missing parameter names
        raise ValueError(f"{name} is missing some of its settings. Open it and fill them in.") from error
    if also and all(entry.keys() == {"column"} for entry in also):
        label += " (also on " + ", ".join(f'"{entry["column"]}"' for entry in also) + ")"
    elif also:
        label += f" (and {len(also)} more)"  # each with its own settings: too long to list
    # The result's index still says which row of `df` each row came from, until it is reset here.
    # merge and sql_query build new rows: comparing them with the old ones would mean nothing.
    changed = 0 if function in (merge, sql_query) else int(changed_rows(df, result).sum())
    return (result if keep_index else result.reset_index(drop=True)), label, changed


def changed_rows(before: pd.DataFrame, after: pd.DataFrame) -> pd.Series:
    """Which rows kept by a step had a value changed by it (a filled gap, a replaced value...), as a True/False mask of `after`.

    Rows are matched on their index and only the columns present before and
    after are compared, so sorting, removing rows or adding a column changes nothing.
    """
    shared = [name for name in after.columns if name in before.columns]
    kept = after.index.isin(before.index)  # rows added by the step (new labels) are not "changed"
    differ = pd.Series(False, index=after.index)
    if not shared or not kept.any() or not after.index.is_unique or not before.index.is_unique:
        return differ
    old, new = before.loc[after.index[kept], shared], after.loc[kept, shared]
    for name in shared:
        if old[name].dtype == new[name].dtype and old[name].equals(new[name]):
            continue  # most steps leave most columns as they were: skip the slow comparison below
        a, b = old[name].astype(object), new[name].astype(object)
        differ.loc[a.index] |= (a != b) & ~(a.isna() & b.isna())  # two empty cells are equal
    return differ


def step_changes(before: pd.DataFrame, step: dict, sources: dict | None = None) -> dict:
    """What a step did to the rows it received, to show them: {removed, edited: {before, after}}.

    `removed` holds the rows it deleted; `edited` the rows whose values it
    changed, as they were and as they are (same rows, same order), as table
    previews. None when the step builds new rows (merge, SQL, file), so its
    rows cannot be compared with the ones it received.
    """
    if step.get("type") in ("merge", "sql_query", FILE):
        return {"removed": None, "edited": None}
    after, _, _ = run_step(before, step, "This step", sources, keep_index=True)
    edited = after.index[changed_rows(before, after)]
    return {
        "removed": table_preview(before[~before.index.isin(after.index)]),
        "edited": {"before": table_preview(before.loc[edited]), "after": table_preview(after.loc[edited])},
    }


def apply_steps(df: pd.DataFrame, steps: list[dict], sources: dict | None = None) -> tuple[pd.DataFrame, list[dict]]:
    """Apply a straight list of steps to a table, in list order (`inputs` is not read).

    Returns the prepared table and a log with one entry per step:
    {id, label, rowsBefore, rowsAfter}.

    Raises ValueError (worded for end users) if a step cannot run on this
    table, for example when a recipe is replayed on a file without the column.
    """
    log = []
    for number, step in enumerate(steps, start=1):
        rows_before = len(df)
        df, label, _ = run_step(df, step, f"Step {number}", sources)
        log.append({"id": step.get("id"), "label": label, "rowsBefore": rows_before, "rowsAfter": len(df)})
    return df, log


def run_pipeline(df: pd.DataFrame, steps: list[dict], sources: dict | None = None) -> tuple[dict[str, pd.DataFrame], list[dict]]:
    """Run a whole pipeline, which may branch, without stopping at the first failure.

    Each step reads the table produced by the step named in its `inputs`
    (or the raw file when `inputs` is empty). `sources`: see `run_step`.

    Returns (tables, results):
    - tables: {step id: the table it produced}, plus the raw file under `SOURCE`.
      Steps that did not succeed are absent.
    - results: one entry per step, in the same order as `steps`:
      {id, status, label, error, rowsBefore, rowsAfter, rowsChanged} where status is "ok",
      "error" (this step failed, see `error`) or "skipped" (it could not run).
    """
    # ponytail: every intermediate table is kept in memory until the end.
    # Fine for files of a few MB; free a table once its last reader ran if it matters.
    tables = {SOURCE: df}
    results: dict[str, dict] = {}

    def record(step: dict, status: str, **details) -> None:
        results[step["id"]] = {"id": step["id"], "status": status, "label": None, "error": None, "rowsBefore": None, "rowsAfter": None, "rowsChanged": None, **details}

    waiting = list(steps)
    while waiting:
        later = []
        for step in waiting:
            parent = (step.get("inputs") or [SOURCE])[0]
            if parent in tables:
                before = tables[parent]
                try:
                    tables[step["id"]], label, changed = run_step(before, step, "This step", sources)
                    record(step, "ok", label=label, rowsBefore=len(before), rowsAfter=len(tables[step["id"]]), rowsChanged=changed)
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
