"""Import and quality report on the three sample datasets, plus parser edge cases."""

from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.main import app
from pybi.io import convert_column, parse_dates, parse_numbers, read_table
from pybi.profiling import profile

DATASETS = Path(__file__).parents[2] / "datasets"


def load(filename: str) -> dict:
    """Read a sample file and return its quality report."""
    df, _ = read_table((DATASETS / filename).read_bytes(), filename)
    return profile(df)


def roles(report: dict) -> dict:
    return {column["name"]: column["role"] for column in report["columns"]}


def test_number_formats():
    text = pd.Series(["1 234,50", "12,5", "-3", "€ 1.234,00", "abc"])
    assert parse_numbers(text).tolist()[:4] == [1234.5, 12.5, -3.0, 1234.0]
    assert parse_numbers(pd.Series(["1,234", "12,345,678"])).tolist() == [1234.0, 12345678.0]
    assert parse_numbers(pd.Series(["1,234.5", "10%"])).tolist() == [1234.5, 10.0]


def test_codes_with_leading_zeros_stay_text():
    assert convert_column(pd.Series(["00123", "04567"])).tolist() == ["00123", "04567"]


def test_date_order_is_detected():
    assert parse_dates(pd.Series(["13/02/2024", "01/03/2024"])).dt.month.tolist() == [2, 3]
    assert parse_dates(pd.Series(["02/13/2024", "03/01/2024"])).dt.month.tolist() == [2, 3]
    assert parse_dates(pd.Series(["2024-01-05"]), dayfirst=True).dt.month.tolist() == [1]
    assert parse_dates(pd.Series(["01/02/2024"]), dayfirst=True).dt.month.tolist() == [2]
    assert convert_column(pd.Series(["31 Jan 2024", "2 Feb 2024"])).dt.day.tolist() == [31, 2]


def test_csv_separators_and_encodings():
    for text, encoding in [("a;b\n1,5;é\n", "cp1252"), ("a\tb\n1.5\té\n", "utf-8"), ("a|b\n1.5|é\n", "utf-8-sig")]:
        df, _ = read_table(text.encode(encoding), "file.csv")
        assert df.iloc[0].tolist() == [1.5, "é"]


def test_unreadable_files_give_clear_errors():
    with pytest.raises(ValueError, match="not supported"):
        read_table(b"x", "photo.png")
    with pytest.raises(ValueError, match="no data"):
        read_table(b"a,b\n", "empty.csv")


def test_sales_business():
    report = load("sales.csv")
    assert report["rows"] == 1215 and report["duplicateRows"] == 15
    assert roles(report) == {
        "N° commande": "identifier", "Date": "date", "Région": "category", "Catégorie": "category",
        "Canal": "category", "Quantité": "measure", "Remise (%)": "measure",
        "Chiffre d'affaires": "measure", "Satisfaction client": "measure",
    }
    revenue = next(c for c in report["columns"] if c["name"] == "Chiffre d'affaires")
    assert revenue["missing"] > 0 and revenue["outliers"] >= 4
    assert {"duplicates", "missing", "outliers"} <= {issue["kind"] for issue in report["issues"]}


def test_students_education():
    report = load("students.xlsx")
    found = roles(report)
    assert found["student_id"] == "identifier" and found["enrolled_on"] == "date"
    assert found["result"] == "category" and found["final_grade"] == "measure"
    assert found["teacher_comment"] == "text"
    assert report["duplicateRows"] == 6


def test_sensors_engineering():
    report = load("sensors.json")
    found = roles(report)
    assert found["timestamp"] == "date" and found["machine"] == "category"
    assert found["power_kw"] == "measure" and found["status"] == "category"
    temperature = next(c for c in report["columns"] if c["name"] == "temperature_c")
    assert temperature["outliers"] >= 8


def test_api_profile_endpoint():
    client = TestClient(app)
    with open(DATASETS / "sales.csv", "rb") as file:
        response = client.post("/profile", files={"file": ("sales.csv", file)})
    assert response.status_code == 200
    assert response.json()["options"] == {"encoding": "cp1252", "separator": ";"}
    assert client.post("/profile", files={"file": ("x.png", b"x")}).status_code == 422


def test_sql_dumps():
    dump = b"""-- MySQL dump
SET NAMES utf8mb4;
CREATE TABLE `small` (`id` int);
INSERT INTO `small` VALUES (1);
-- Table structure for orders
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `orders` (
  `id` int NOT NULL,
  `city` varchar(20),
  `amount` decimal(10,2),
  `day` date
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO `orders` VALUES (1,'Paris',12.50,'2024-01-31'),(2,'Lyon;Nord',NULL,'2024-02-01');
"""
    df, options = read_table(dump, "shop.sql")
    assert options["table"] == "orders"  # the biggest table, remembered for the next version of the file
    assert df["city"].tolist() == ["Paris", "Lyon;Nord"]
    assert df["amount"].iloc[0] == 12.5 and pd.isna(df["amount"].iloc[1])
    assert pd.api.types.is_datetime64_any_dtype(df["day"])
    assert read_table(dump, "shop.sql", {"table": "small"})[0]["id"].tolist() == [1]
    with pytest.raises(ValueError, match="no table with rows"):
        read_table(b"CREATE TABLE t (a int);", "empty.sql")


def test_sql_dump_cannot_touch_files(tmp_path):
    target = tmp_path / "written.db"
    dump = f"ATTACH DATABASE '{target}' AS x; CREATE TABLE x.t (a int);\nCREATE TABLE t (a int);\nINSERT INTO t VALUES (1);".encode()
    df, _ = read_table(dump, "evil.sql")
    assert df["a"].tolist() == [1]
    assert not target.exists()
