# engine — the Python analysis engine

All data logic lives here. It is stateless: each request carries the file to work
on and nothing is remembered. It never accesses the database.

| Path | Responsibility |
|---|---|
| `pybi/io.py` | Read CSV/Excel/JSON; detect separator, encoding, number and date formats |
| `pybi/roles.py` | Decide what each column is: date, measure, category, identifier, free text |
| `pybi/profiling.py` | Quality report: missing values, duplicates, outliers, distributions, issues |
| `pybi/steps.py` | Preparation steps (cleaning, conditional replace, hand edits of the table, formats, computed columns, SQL, merge); `apply_steps` runs a straight list of them, `run_pipeline` runs a branching pipeline and reports each step's outcome |
| `pybi/charts.py` | Dashboard numbers: filters, chart series (bar, line, area, pie, scatter, histogram), KPI values |
| `pybi/suggest.py` | Auto-dashboard: proposes indicators and charts from column roles |
| `pybi/ml.py` | Prediction: chooses classification or regression, compares four kinds of model against a baseline (share kept aside, folds and seed are settings), explains the result |
| `pybi/forecast.py` | Forecast of a measure over time with an 80% uncertainty range (exponential smoothing) |
| `api/main.py` | FastAPI routes. Thin: they only call `pybi` |
| `tests/` | pytest suite run on the files in `../datasets` |

`pybi` does not import FastAPI, so it can be used and tested on its own:

```python
from pybi.io import read_table
from pybi.profiling import profile
df, options = read_table(open("../datasets/sales.csv", "rb").read(), "sales.csv")
print(profile(df)["issues"])          # each issue lists its one-click fixes
```

Commands (from this folder):

```bash
uv run pytest                                  # tests
uv run uvicorn api.main:app --port 8000        # run alone; API docs at http://localhost:8000/docs
```
