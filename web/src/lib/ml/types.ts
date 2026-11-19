// Shapes of the JSON returned by the engine's ML and forecast routes (engine/pybi/ml.py, forecast.py).

/** One column the model learns from, with what the what-if simulator needs to draw its input. */
export type ModelFeature = { name: string; /** Share of the model's skill owed to this column (0 to 1). */ importance: number } & (
  | { type: "number"; min: number; max: number; default: number }
  | { type: "category"; options: string[]; default: string }
);

export type ModelReport = {
  /** "regression" predicts a quantity, "classification" one of a few labels. */
  task: "regression" | "classification";
  target: string;
  /** The kind of model kept (absent on models trained before several kinds were offered: a random forest). */
  algorithm?: string;
  algorithmName?: string;
  /** How each kind of model did when they were compared. `score`: share of right answers, or average error. */
  candidates?: { key: string; name: string; score: number }[];
  trainRows: number;
  testRows: number;
  /** How it was trained (absent on older models: 20% kept aside, 3 parts, split 0). */
  settings?: { testSize: number; folds: number; seed: number };
  /** Most important first. */
  features: ModelFeature[];
  /** Regression: error, baselineError, improvement. Classification: accuracy, baselineAccuracy, improvement. */
  metrics: Record<string, number>;
  /** Sentences written for non-experts. */
  explanation: string[];
  warnings: string[];
  /** Regression only: [real value, predicted value] on unseen rows. */
  predictions?: [number, number][];
  /** Classification only: the possible answers, and how often each real one (row) got each prediction (column). */
  labels?: string[];
  confusion?: number[][];
};

export type Prediction = { prediction: number | string; probabilities?: Record<string, number> };

export type ForecastResult = {
  period: string;
  history: { label: string; value: number }[];
  forecast: { label: string; value: number; low: number; high: number }[];
  explanation: string[];
};

/** `agg`: follow the total or the average per period; "auto" lets the engine guess from the column name. */
export type ForecastRequest = { date: string; value: string; agg: "auto" | "sum" | "mean"; horizon?: number };
