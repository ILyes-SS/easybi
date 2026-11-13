"""Column understanding: what each column *is*, beyond its storage type.

Roles drive everything generic in the app (which charts to suggest, what can
be summed, what can be predicted), so no dataset needs special code.
"""

import re

import pandas as pd

ID_NAME = re.compile(r"(^|[\s_.-])(id|code|ref|no|num|number|key|uuid)($|[\s_.-])|id$", re.IGNORECASE)


def detect_type(column: pd.Series) -> str:
    """Return the simple data type: "number", "date", "boolean" or "text"."""
    if pd.api.types.is_bool_dtype(column):
        return "boolean"
    if pd.api.types.is_numeric_dtype(column):
        return "number"
    if pd.api.types.is_datetime64_any_dtype(column):
        return "date"
    return "text"


def detect_role(column: pd.Series) -> str:
    """Return the analytical role of a column.

    - "date": a point in time (x-axis of trends, forecasting)
    - "measure": a number that makes sense to sum or average
    - "category": a small set of repeated labels (grouping, filters)
    - "identifier": labels each row; useless to aggregate or predict from
    - "text": free text such as comments
    """
    kind = detect_type(column)
    values = column.dropna()
    if kind == "date":
        return "date"
    if kind == "boolean" or values.empty:
        return "category"

    # "Mostly" rather than "all" unique, so a few duplicated rows don't hide an identifier.
    mostly_unique = len(values) > 1 and values.nunique() / len(values) > 0.95
    if kind == "number":
        whole_numbers = (values % 1 == 0).all()
        # ponytail: name-based heuristic. A unique whole-number column is an
        # identifier only if it is named like one or counts 1, 2, 3...
        # Let users override the role in the UI if this guesses wrong.
        if mostly_unique and whole_numbers:
            counts_up = (pd.Series(values.unique()).sort_values().diff().dropna() == 1).all()
            if counts_up or ID_NAME.search(str(column.name)):
                return "identifier"
        return "measure"

    texts = values.astype(str)
    # Long values, or mostly distinct multi-word values, are sentences rather than labels.
    if texts.str.len().mean() > 40 or (values.nunique() / len(values) > 0.5 and texts.str.count(" ").mean() >= 2):
        return "text"
    return "identifier" if mostly_unique else "category"
