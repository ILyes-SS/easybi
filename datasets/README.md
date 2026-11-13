# datasets — sample files from three domains

Synthetic and deliberately messy, to prove the app handles different data without
code changes. Regenerate with `cd engine && uv run python ../datasets/generate.py`
(fixed seed: the files come out identical).

| File | Domain | Format traps | Quality problems | Pattern for ML / forecasting |
|---|---|---|---|---|
| `sales.csv` | Business | `;` separator, cp1252 encoding, `dd/mm/yyyy` dates, `1 234,50` numbers, accents | 15 duplicate rows, missing values, 4 data-entry errors (x40) | Revenue grows over time and peaks in Nov-Dec |
| `students.xlsx` | Education | Excel typed cells, free-text comments | 6 duplicate rows, missing values, impossible study hours | Final grade depends on study hours, absences, previous grade |
| `sensors.json` | Engineering | JSON records, ISO timestamps | Missing readings, 8 sensor glitches (150 °C) | Power depends on load and temperature; daily cycle |
