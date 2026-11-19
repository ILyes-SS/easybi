"""Introductory machine learning: predict one column from the others.

The user only picks the column to predict. Everything else is decided here:
classification or regression, which columns to use, a naive baseline to beat,
a better model, and an explanation written for someone who has never heard
of "accuracy" or "R²".
"""

import io

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import GradientBoostingClassifier, GradientBoostingRegressor, RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import accuracy_score, confusion_matrix, mean_absolute_error
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from pybi.profiling import short
from pybi.roles import detect_role

MIN_ROWS = 40  # fewer rows than this cannot be split into "learn" and "check" parts meaningfully
MAX_CLASSES = 15  # more possible answers than this is not an introductory problem
MAX_CATEGORY_VALUES = 50  # text columns with more distinct values are closer to identifiers than categories
SEED = 0  # fixed, so training twice on the same data gives the same model

# The kinds of model on offer: key -> (name, one-line explanation, regression model, classification model).
# With "auto" all of them are tried and the best one is kept (see `pick_algorithm`).
ALGORITHMS = {
    "forest": ("Random forest", "many decision trees that vote",
               lambda: RandomForestRegressor(n_estimators=100, min_samples_leaf=5, random_state=SEED),
               lambda: RandomForestClassifier(n_estimators=100, min_samples_leaf=5, random_state=SEED)),
    "boosting": ("Gradient boosting", "trees built one after the other, each correcting the mistakes of the previous ones",
                 lambda: GradientBoostingRegressor(random_state=SEED), lambda: GradientBoostingClassifier(random_state=SEED)),
    "linear": ("Linear model", "a weighted sum of the columns, the simplest model to explain",
               lambda: Ridge(), lambda: LogisticRegression(max_iter=1000)),
    "tree": ("Decision tree", "a single tree of yes/no questions",
             lambda: DecisionTreeRegressor(max_depth=5, min_samples_leaf=5, random_state=SEED),
             lambda: DecisionTreeClassifier(max_depth=5, min_samples_leaf=5, random_state=SEED)),
}


def choose_task(target: pd.Series) -> str:
    """Decide what kind of prediction a column calls for.

    - "regression": the answer is a quantity (a number with many different values)
    - "classification": the answer is one of a few labels (text, yes/no, or a number with few values)

    Raises ValueError, worded for end users, when the column cannot be predicted.
    """
    values = target.dropna()
    role = detect_role(target)
    if role in ("identifier", "text", "date"):
        reason = {"identifier": "is different on every row", "text": "is free text", "date": "is a date"}[role]
        raise ValueError(f'"{target.name}" {reason}, so there is no pattern to learn. Pick a number or a category.')
    if len(values) < MIN_ROWS:
        raise ValueError(f"At least {MIN_ROWS} rows with a known answer are needed to learn from; this data has {len(values)}.")
    if pd.api.types.is_numeric_dtype(values) and not pd.api.types.is_bool_dtype(values) and values.nunique() > MAX_CLASSES:
        return "regression"
    if values.nunique() < 2:
        raise ValueError(f'"{target.name}" has the same value on every row, so there is nothing to predict.')
    if values.nunique() > MAX_CLASSES:
        raise ValueError(f'"{target.name}" has {values.nunique()} different values, too many to predict reliably.')
    if values.value_counts().min() < 2:
        raise ValueError(f'Some values of "{target.name}" appear only once, which is too rare to learn.')
    return "classification"


def usable_features(df: pd.DataFrame, target: str) -> list[str]:
    """Columns the model may learn from: measures and small categories.

    Identifiers and free text carry no reusable pattern. Dates are left out
    too: a model cannot be asked "what if" about a date it has never seen.
    """
    features = []
    for name in df.columns:
        role = detect_role(df[name])
        # An empty column (one just added by hand, say) has nothing to learn from.
        if name == target or role not in ("measure", "category") or df[name].isna().all():
            continue
        if role == "category" and df[name].nunique() > MAX_CATEGORY_VALUES:
            continue
        features.append(name)
    return features


def build_pipeline(df: pd.DataFrame, features: list[str], model) -> Pipeline:
    """Preparation + model in one object, so predicting later repeats the exact same preparation.

    Numbers: missing values become the median, then every column is put on the
    same scale (linear models need it, trees do not mind). Categories: missing
    values become the most frequent one, then each category becomes its own
    0/1 column (models only understand numbers).
    """
    numeric = [name for name in features if pd.api.types.is_numeric_dtype(df[name]) and not pd.api.types.is_bool_dtype(df[name])]
    categorical = [name for name in features if name not in numeric]
    prepare = ColumnTransformer([
        ("numbers", Pipeline([("fill", SimpleImputer(strategy="median")), ("scale", StandardScaler())]), numeric),
        ("categories", Pipeline([
            ("fill", SimpleImputer(strategy="most_frequent")),
            ("encode", OneHotEncoder(handle_unknown="ignore")),  # a category never seen before is simply ignored
        ]), categorical),
    ])
    return Pipeline([("prepare", prepare), ("model", model)])


def describe_feature(column: pd.Series, importance: float) -> dict:
    """What the what-if simulator needs to draw an input for this column."""
    values = column.dropna()
    info = {"name": str(column.name), "importance": round(float(importance), 4)}
    if pd.api.types.is_numeric_dtype(values) and not pd.api.types.is_bool_dtype(values):
        return {**info, "type": "number", "min": float(values.min()), "max": float(values.max()), "default": float(values.median())}
    options = sorted(values.astype(str).unique())
    return {**info, "type": "category", "options": options, "default": str(values.astype(str).mode().iloc[0])}


def percent(share: float) -> str:
    """0.71 -> "71%". One decimal near 100%, so "99.7%" is not rounded up to a misleading "100%"."""
    return f"{share:.1%}" if 0.99 < share < 1 else f"{share:.0%}"


def join_names(names: list[str]) -> str:
    """["a", "b", "c"] -> '"a", "b" and "c"'."""
    quoted = [f'"{name}"' for name in names]
    return quoted[0] if len(quoted) == 1 else f'{", ".join(quoted[:-1])} and {quoted[-1]}'


def pick_algorithm(X: pd.DataFrame, y: pd.Series, features: list[str], task: str, folds: int = 3) -> tuple[str, list[dict]]:
    """Try every kind of model and say which one does best.

    Each is scored by cross-validation on the learning rows only: they are cut
    in `folds` parts, and the model is trained on all but one and checked on
    that one, once per part. The rows kept aside for the final check are never used here, so that
    check stays honest.

    Returns (best key, [{key, name, score}]) where score is the share of right
    answers (classification) or the average error (regression).
    """
    index = 2 if task == "regression" else 3
    scoring = "neg_mean_absolute_error" if task == "regression" else "accuracy"
    results = []
    for key, entry in ALGORITHMS.items():
        scores = cross_val_score(build_pipeline(X, features, entry[index]()), X, y, cv=folds, scoring=scoring)
        results.append({"key": key, "name": entry[0], "score": round(abs(float(scores.mean())), 4), "rank": float(scores.mean())})
    best = max(results, key=lambda result: result["rank"])["key"]
    return best, [{name: value for name, value in result.items() if name != "rank"} for result in results]


def train(df: pd.DataFrame, target: str, features: list[str] | None = None, algorithm: str = "auto",
          test_size: float = 0.2, folds: int = 3, seed: int = SEED) -> tuple[dict, bytes]:
    """Train a model that predicts `target`, and explain how good it is.

    Args:
        df: the prepared table.
        target: name of the column to predict.
        features: columns to learn from; by default every usable column.
        algorithm: a key of `ALGORITHMS`, or "auto" to try them all and keep the best.
        test_size: the share of rows kept aside to check the model (0.1 to 0.5).
        folds: in how many parts "auto" cuts the learning rows to compare the models (2 to 10).
        seed: which random split of the rows; the same seed gives the same split.

    Returns:
        (report, model_file). `report` is JSON-safe: task, metrics, baseline,
        feature importances, plain-language `explanation` and `warnings`.
        `model_file` is the trained model, to be stored and sent back to `predict`.

    Raises ValueError with a message for end users when training is not possible.
    """
    if target not in df.columns:
        raise ValueError(f'The column "{target}" is not in this data.')
    if not 0.1 <= test_size <= 0.5:
        raise ValueError("Keep between 10% and 50% of the rows aside to check the model.")
    if not 2 <= folds <= 10:
        raise ValueError("Compare the models on 2 to 10 parts of the rows.")
    task = choose_task(df[target])
    allowed = usable_features(df, target)
    features = [name for name in (features or allowed) if name in allowed]
    if not features:
        raise ValueError("There is no usable column to learn from. The model needs at least one number or category column.")

    known = df[df[target].notna()]
    X = known[features].copy()
    for name in X.columns:  # booleans and text become plain text, the form the encoder expects
        if not pd.api.types.is_numeric_dtype(X[name]) or pd.api.types.is_bool_dtype(X[name]):
            X[name] = X[name].astype("string").astype(object).where(X[name].notna(), np.nan)
    y = known[target] if task == "regression" else known[target].astype(str)

    # The model learns on most rows (80% by default) and is judged on the rest, which it has never seen.
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=seed, stratify=y if task == "classification" else None
    )
    candidates = []
    if algorithm == "auto":
        algorithm, candidates = pick_algorithm(X_train, y_train, features, task, folds)
    elif algorithm not in ALGORITHMS:
        raise ValueError(f'"{algorithm}" is not a known kind of model.')
    name, how_it_works = ALGORITHMS[algorithm][:2]
    model = build_pipeline(X, features, ALGORITHMS[algorithm][2 if task == "regression" else 3]()).fit(X_train, y_train)
    # Baseline = the best you can do without looking at any column: always answer the average / the most common value.
    baseline = (DummyRegressor(strategy="mean") if task == "regression" else DummyClassifier(strategy="most_frequent")).fit(X_train, y_train)
    predicted, naive = model.predict(X_test), baseline.predict(X_test)

    # Importance = how much worse the model gets when one column is shuffled.
    # Measured on the unseen rows and per original column, so it reads naturally.
    shuffled = permutation_importance(model, X_test, y_test, n_repeats=5, random_state=SEED)
    importance = np.clip(shuffled.importances_mean, 0, None)
    shares = importance / importance.sum() if importance.sum() > 0 else importance
    ranked = sorted(zip(features, shares), key=lambda pair: -pair[1])
    top = [name for name, share in ranked[:3] if share > 0.02]

    report = {
        "task": task,
        "target": target,
        "algorithm": algorithm,
        "algorithmName": name,
        "candidates": candidates,  # how each kind of model did, when they were compared
        "trainRows": len(X_train),
        "testRows": len(X_test),
        "settings": {"testSize": test_size, "folds": folds, "seed": seed},
        "features": [describe_feature(known[name], share) for name, share in ranked],
        "warnings": [],
    }
    explanation = []

    if task == "regression":
        error, naive_error = mean_absolute_error(y_test, predicted), mean_absolute_error(y_test, naive)
        gain = 1 - error / naive_error if naive_error else 0.0
        misses = np.abs(y_test.to_numpy() - predicted)
        report["metrics"] = {"error": float(error), "baselineError": float(naive_error), "improvement": float(gain)}
        sample = pd.DataFrame({"actual": y_test.to_numpy(), "predicted": predicted}).head(300).round(4)
        report["predictions"] = sample.values.tolist()  # [[actual, predicted], ...] for the chart
        explanation.append(
            f'On {len(X_test)} rows it had never seen, the model\'s predictions of "{target}" were off by {short(error)} on average '
            f"(values range from {short(y.min())} to {short(y.max())})."
        )
        explanation.append(
            f"Always guessing the average would be off by {short(naive_error)}. "
            + (f"The model's error is {gain:.0%} smaller, so the other columns really help." if gain > 0.1
               else "The model is hardly better than that guess: the other columns say little about this one.")
        )
        explanation.append(f"Half of its predictions were within {short(np.median(misses))} of the real value; its largest miss was {short(misses.max())}.")
        score, learned = gain, gain > 0.1
    else:
        accuracy, naive_accuracy = accuracy_score(y_test, predicted), accuracy_score(y_test, naive)
        labels = sorted(y.unique())
        matrix = confusion_matrix(y_test, predicted, labels=labels)
        report["metrics"] = {"accuracy": float(accuracy), "baselineAccuracy": float(naive_accuracy), "improvement": float(accuracy - naive_accuracy)}
        report["labels"] = labels
        report["confusion"] = matrix.tolist()  # rows = real value, columns = predicted value
        explanation.append(f'On {len(X_test)} rows it had never seen, the model predicted "{target}" correctly {percent(accuracy)} of the time.')
        explanation.append(
            f'Always answering the most common value ("{naive[0]}") would be right {percent(naive_accuracy)} of the time. '
            + ("So the model has learned something real." if accuracy - naive_accuracy > 0.05
               else "The model is hardly better than that guess: the other columns say little about this one.")
        )
        mistakes = matrix.copy()
        np.fill_diagonal(mistakes, 0)
        if mistakes.sum() == 0:
            explanation.append("It made no mistake on those rows.")
        else:
            real, said = np.unravel_index(mistakes.argmax(), mistakes.shape)
            explanation.append(
                f'Its most frequent mistake: answering "{labels[said]}" when the real value was "{labels[real]}" '
                f"({mistakes[real, said]} of its {mistakes.sum()} errors)."
            )
        score, learned = accuracy, accuracy - naive_accuracy > 0.05

    if top:
        explanation.append(f"What matters most for the prediction: {join_names(top)}.")
    explanation.append(
        f'The model is a "{name}" ({how_it_works}).'
        + (f" {len(candidates)} kinds of model were compared on the learning rows and it did best." if candidates else "")
    )
    # A result this clean usually means one column is the answer in disguise
    # (e.g. predicting "pass/fail" from the grade it is computed from).
    if learned and ranked[0][1] > 0.8 and score > 0.95:
        report["warnings"].append(
            f'"{ranked[0][0]}" alone almost gives the answer. If it is computed from "{target}" (or the other way round), '
            "the model is not really predicting anything: train again without that column."
        )
    report["explanation"] = explanation

    buffer = io.BytesIO()
    # compress: the file is stored and sent back for every what-if prediction, so smaller is better.
    joblib.dump({"pipeline": model, "features": features, "task": task, "target": target}, buffer, compress=3)
    return report, buffer.getvalue()


def predict(model_file: bytes, inputs: dict) -> dict:
    """Predict one case with a model produced by `train` (the what-if simulator).

    `inputs` maps feature names to values; missing ones are treated as unknown.
    Returns {"prediction"} plus, for classification, {"probabilities": {label: share}}.
    """
    # ponytail: joblib files can run code when loaded. Safe here because only
    # files written by `train` above are ever stored. Before accepting models
    # from users, switch to a data-only format (skops, ONNX).
    saved = joblib.load(io.BytesIO(model_file))
    row = pd.DataFrame([{name: inputs.get(name) for name in saved["features"]}])
    row = row.where(row.notna(), np.nan)
    pipeline = saved["pipeline"]
    if saved["task"] == "regression":
        return {"prediction": round(float(pipeline.predict(row)[0]), 4)}
    shares = pipeline.predict_proba(row)[0]
    return {
        "prediction": str(pipeline.predict(row)[0]),
        "probabilities": {str(label): round(float(share), 4) for label, share in zip(pipeline.classes_, shares)},
    }
