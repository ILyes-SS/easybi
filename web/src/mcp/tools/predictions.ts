import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ModelReport } from "@/lib/ml/types";
import { forecastDataset, predictCase, requireModel, trainAndSaveModel } from "@/lib/services/ml";
import { answer } from "../result";

/** Tools about predictions: training a model, asking it "what if", forecasting. */
export function registerPredictionTools(server: McpServer, baseUrl: string) {
  server.registerTool(
    "train_model",
    {
      description:
        "Train a model that predicts one column of a dataset from the others. Classification or regression is chosen automatically. " +
        "Returns a plain-language explanation (compare it with the naive baseline), the most important columns, and warnings. " +
        "If a warning says a column gives the answer away, train again with `features` leaving that column out.",
      inputSchema: {
        datasetId: z.string(),
        target: z.string().describe("Column to predict (a number or a category)"),
        features: z.array(z.string()).optional().describe("Columns to learn from; default: every suitable column"),
      },
    },
    ({ datasetId, target, features }) =>
      answer(async () => {
        const model = await trainAndSaveModel(datasetId, target, features ?? null);
        const report = model.report as ModelReport;
        return {
          modelId: model.id,
          task: report.task,
          metrics: report.metrics,
          explanation: report.explanation,
          warnings: report.warnings,
          // What predict_with_model accepts: each input with its range or options.
          inputs: report.features,
          page: `${baseUrl}/models/${model.id}`,
        };
      }),
  );

  server.registerTool(
    "predict_with_model",
    {
      description:
        "What-if: ask a trained model what it predicts for given values. `inputs` maps column names to values " +
        "(see `inputs` returned by train_model); columns left out are treated as unknown.",
      inputSchema: { modelId: z.string(), inputs: z.record(z.string(), z.union([z.string(), z.number()])) },
    },
    ({ modelId, inputs }) =>
      answer(async () => {
        const model = await requireModel(modelId);
        return { predicts: model.target, ...(await predictCase(modelId, inputs)) };
      }),
  );

  server.registerTool(
    "forecast",
    {
      description:
        "Forecast the next periods of a number column over a date column. Returns the history, the forecast with a low-high range " +
        "(it should contain the real value about 8 times out of 10) and a plain-language explanation.",
      inputSchema: {
        datasetId: z.string(),
        date: z.string().describe("Date column"),
        value: z.string().describe("Number column to forecast"),
        agg: z.enum(["auto", "sum", "mean"]).default("auto").describe("Follow the total or the average per period"),
        horizon: z.number().int().min(1).max(60).optional().describe("Number of periods ahead"),
      },
    },
    ({ datasetId, ...request }) => answer(() => forecastDataset(datasetId, request)),
  );
}
