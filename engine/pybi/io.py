"""Reading user files (CSV, Excel, JSON, SQL dumps) into a clean pandas DataFrame.

The goal is that a non-programmer can drop any reasonable export and get
correct column types without choosing separators, encodings or formats.
"""

import csv
import io
import json
import re
import sqlite3
import time

import pandas as pd

# A column is converted to numbers/dates only if at least this share of its
# values can be parsed. The few that cannot become "missing" and show up in the
# quality report, instead of one typo keeping the whole column as text.
MIN_PARSE_RATIO = 0.9

# Numeric dates (2024-01-31, 31/01/2024, 31.01.24, optional time) and dates
# with a month name (31 Jan 2024, January 31, 2024).
DATE_PATTERN = re.compile(
    r"^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}([ T]\d{1,2}:\d{2}.*)?$"
    r"|^\d{1,2} [^\W\d]{3,9}\.? \d{4}$"
    r"|^[^\W\d]{3,9} \d{1,2},? \d{4}$"
)
THOUSANDS_COMMA = re.compile(r"-?\d{1,3}(,\d{3})+")
JUNK_IN_NUMBERS = re.compile(r"[\s€$£%]")  # \s also matches non-breaking spaces


def read_table(data: bytes, filename: str, options: dict | None = None) -> tuple[pd.DataFrame, dict]:
    """Read an uploaded file into a DataFrame with detected column types.

    Args:
        data: raw file content.
        filename: original name; only its extension is used, to pick the reader.
        options: optional overrides, e.g. {"separator": ";", "encoding": "cp1252"}.

    Returns:
        (df, used_options). used_options records what was detected, so the
        exact same reading can be repeated later (recipe replay).

    Raises:
        ValueError: with a message written for end users if the file is unreadable.
    """
    options = dict(options or {})
    extension = filename.rsplit(".", 1)[-1].lower()
    try:
        if extension in ("xlsx", "xls"):
            df = pd.read_excel(io.BytesIO(data))
        elif extension == "json":
            df = _read_json(data)
        elif extension in ("csv", "tsv", "txt"):
            df = _read_csv(data, options)
        elif extension == "sql":
            df = _read_sql(data, options)
        else:
            raise ValueError(f"Files of type .{extension} are not supported. Use CSV, Excel, JSON or SQL.")
    except ValueError:
        raise
    except Exception as error:  # pandas raises many different error types
        raise ValueError(f"This file could not be read: {error}") from error

    if df.empty or len(df.columns) == 0:
        raise ValueError("This file contains no data.")

    df.columns = [str(name).strip() for name in df.columns]
    df = df.dropna(how="all").reset_index(drop=True)  # fully blank lines are noise
    dayfirst = options.get("separator") == ";"  # ";" files are typically European
    for name in df.columns:
        df[name] = convert_column(df[name], dayfirst)
    return df, options


def _read_csv(data: bytes, options: dict) -> pd.DataFrame:
    """Decode and split a delimited text file, detecting encoding and separator."""
    encoding = options.get("encoding")
    if encoding:
        text = data.decode(encoding)
    else:
        # ponytail: two candidates cover almost all real exports (UTF-8, and
        # Excel on Windows). Add the `charset-normalizer` package if users
        # bring other encodings. cp1252 is tried last because it rarely fails.
        for encoding in ("utf-8-sig", "cp1252", "latin-1"):
            try:
                text = data.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
    options["encoding"] = encoding

    if not options.get("separator"):
        sample = text[:20_000]
        try:
            options["separator"] = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
        except csv.Error:
            # Sniffer gives up on unusual files: fall back to the most frequent candidate.
            options["separator"] = max(",;\t|", key=sample.count)

    # dtype=str: we do our own type detection, because pandas would not
    # understand "1 234,50" and would silently drop leading zeros in codes.
    return pd.read_csv(io.StringIO(text), sep=options["separator"], dtype=str, skipinitialspace=True)


def _read_json(data: bytes) -> pd.DataFrame:
    """Accept a list of records, or an object that wraps one (e.g. {"data": [...]})."""
    content = json.loads(data.decode("utf-8-sig"))
    if isinstance(content, dict):
        lists = [value for value in content.values() if isinstance(value, list)]
        if len(lists) != 1:
            raise ValueError("This JSON file must contain one list of records.")
        content = lists[0]
    return pd.json_normalize(content)  # flattens nested objects into "a.b" columns


SQL_SECONDS = 10  # loading a dump that takes longer than this is stopped

# What a SQL dump may do while it is loaded: create tables and fill them. Everything
# else (ATTACH DATABASE, which would write files on the server, PRAGMA...) is refused.
SQL_DUMP_ALLOWED = {
    sqlite3.SQLITE_CREATE_TABLE, sqlite3.SQLITE_CREATE_INDEX, sqlite3.SQLITE_INSERT, sqlite3.SQLITE_UPDATE,
    sqlite3.SQLITE_DELETE, sqlite3.SQLITE_READ, sqlite3.SQLITE_SELECT, sqlite3.SQLITE_FUNCTION,
    sqlite3.SQLITE_TRANSACTION, sqlite3.SQLITE_SAVEPOINT, sqlite3.SQLITE_DROP_TABLE, sqlite3.SQLITE_ALTER_TABLE,
}
SQL_LEADING_COMMENTS = re.compile(r"^(\s+|--[^\n]*\n?|/\*.*?\*/)*", re.S)


def _read_sql(data: bytes, options: dict) -> pd.DataFrame:
    """Read a SQL dump (CREATE TABLE + INSERT statements) and return one of its tables.

    The dump is loaded into a throwaway in-memory SQLite database, statement by
    statement: statements SQLite does not understand (SET, LOCK TABLES...) are
    skipped. The biggest table is used, unless `options["table"]` names one;
    the choice is recorded so a new version of the file reads the same table.
    """
    # ponytail: SQLite reads the common dumps (SQLite, PostgreSQL --inserts, simple MySQL).
    # A MySQL "CREATE TABLE ... ENGINE=InnoDB" is retried without its table options;
    # anything more exotic needs a real converter (e.g. the sqlglot package).
    text = data.decode("utf-8-sig", errors="replace")
    connection = sqlite3.connect(":memory:")
    try:
        connection.set_authorizer(lambda action, *_: sqlite3.SQLITE_OK if action in SQL_DUMP_ALLOWED else sqlite3.SQLITE_DENY)
        deadline = time.monotonic() + SQL_SECONDS
        connection.set_progress_handler(lambda: time.monotonic() > deadline, 10_000)
        statement = ""
        # Cut at every ";", and run once the text so far is a whole statement (a ";" inside quotes is not the end).
        for piece in text.split(";"):
            statement += piece + ";"
            if not sqlite3.complete_statement(statement):
                continue
            try:
                connection.execute(statement)
            except sqlite3.Error as error:
                if "interrupted" in str(error):
                    raise ValueError("This SQL file takes too long to load.") from error
                # MySQL table options after the closing parenthesis: drop them and try again.
                if SQL_LEADING_COMMENTS.sub("", statement).upper().startswith("CREATE TABLE"):
                    try:
                        connection.execute(statement[: statement.rfind(")") + 1])
                    except sqlite3.Error:
                        pass
            statement = ""
        connection.set_authorizer(None)
        tables = [name for (name,) in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
        sizes = {name: connection.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0] for name in tables}
        if not any(sizes.values()):
            raise ValueError("This SQL file has no table with rows. It must contain CREATE TABLE and INSERT statements.")
        table = options.get("table") if options.get("table") in sizes else max(sizes, key=sizes.get)
        options["table"] = table
        df = pd.read_sql_query(f'SELECT * FROM "{table}"', connection)
    finally:
        connection.close()
    # Values come back as SQLite stored them; text columns get the same detection as a CSV.
    return df.apply(lambda column: column.astype("string") if column.dtype == object else column)


def convert_column(column: pd.Series, dayfirst: bool = False) -> pd.Series:
    """Turn a text column into numbers or dates when its values look like them."""
    if not pd.api.types.is_string_dtype(column):
        return column  # already typed by Excel/JSON, or mixed/nested values
    text = column.str.strip()
    text = text.where(text != "")  # empty text counts as missing
    filled = text.dropna()
    if filled.empty:
        return text

    if not filled.str.match(r"-?0\d").any():  # "00123" is a code, not the number 123
        numbers = parse_numbers(filled)
        if numbers.notna().mean() >= MIN_PARSE_RATIO:
            return numbers.reindex(column.index)

    if filled.str.match(DATE_PATTERN).mean() >= MIN_PARSE_RATIO:
        dates = parse_dates(filled, dayfirst)
        if dates.notna().mean() >= MIN_PARSE_RATIO:
            return dates.reindex(column.index)
    return text


def parse_numbers(text: pd.Series) -> pd.Series:
    """Parse numbers written in any common style: "1 234,50", "1,234.50", "12 %", "€ 3.5".

    Values that are not numbers become NaN.
    """
    clean = text.str.replace(JUNK_IN_NUMBERS, "", regex=True)
    only_commas = clean[clean.str.contains(",") & ~clean.str.contains(".", regex=False)]
    # "1,234" alone is ambiguous. Decide for the whole column: commas are
    # thousands separators only if every comma value fits that pattern.
    comma_is_thousands = len(only_commas) > 0 and only_commas.str.fullmatch(THOUSANDS_COMMA).all()

    def to_standard(value: str) -> str:
        if "," in value and "." in value:
            # Both present: the one that comes last is the decimal mark.
            if value.rfind(",") > value.rfind("."):
                return value.replace(".", "").replace(",", ".")
            return value.replace(",", "")
        if comma_is_thousands:
            return value.replace(",", "")
        return value.replace(",", ".")

    return pd.to_numeric(clean.map(to_standard), errors="coerce")


def parse_dates(text: pd.Series, dayfirst: bool = False) -> pd.Series:
    """Parse dates, working out whether the day or the month is written first.

    "13/02/2024" can only be day-first and "02/13/2024" only month-first, so
    one such value settles the order for the whole column. If every value is
    ambiguous (like "01/02/2024"), the `dayfirst` argument decides.
    """
    parts = text.str.extract(r"^(\d{1,2})[-/.](\d{1,2})[-/.]").apply(pd.to_numeric)
    if text.str.match(r"\d{4}").any():
        dayfirst = False  # year-first (ISO) dates are never day-first
    elif (parts[0] > 12).any():
        dayfirst = True
    elif (parts[1] > 12).any():
        dayfirst = False
    return pd.to_datetime(text, errors="coerce", format="mixed", dayfirst=dayfirst)
