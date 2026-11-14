// End-to-end check of the MCP server: does everything an AI assistant would
// do, through the real protocol, on the three example datasets.
//
//   node scripts/test-mcp.mjs [http://localhost:3000]
//
// The app must be running. The datasets it creates are deleted at the end.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.argv[2] ?? "http://localhost:3000";
const client = new Client({ name: "pybi-test", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`)));

/** Call a tool and return its JSON answer; fail with the tool's message if it reports an error. */
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, `${name} failed: ${result.content[0].text}`);
  return JSON.parse(result.content[0].text);
}

const { tools } = await client.listTools();
console.log(`${tools.length} tools: ${tools.map((tool) => tool.name).join(", ")}`);
assert.equal(tools.length, 14);

// What to predict and forecast in each example.
const cases = {
  sales: { target: "Chiffre d'affaires", date: "Date", chartX: "Région" },
  students: { target: "final_grade", date: "enrolled_on", chartX: "program" },
  sensors: { target: "power_kw", date: "timestamp", chartX: "machine" },
};
const created = [];
try {
  for (const [templateId, { target, date, chartX }] of Object.entries(cases)) {
    // Data and preparation
    const example = await call("create_example", { templateId });
    created.push(example.datasetId);
    assert.ok((await call("list_datasets")).some((dataset) => dataset.id === example.datasetId));
    let quality = await call("inspect_quality", { datasetId: example.datasetId });
    const stepsBefore = quality.appliedSteps.length;
    quality = await call("apply_preparation_step", { datasetId: example.datasetId, type: "drop_duplicates", params: {} });
    assert.equal(quality.appliedSteps.length, stepsBefore + 1);
    quality = await call("undo_last_step", { datasetId: example.datasetId });
    assert.equal(quality.appliedSteps.length, stepsBefore);

    // Dashboard
    const dashboard = await call("create_dashboard", { datasetId: example.datasetId, suggest: true });
    const chart = await call("add_chart", { dashboardId: dashboard.dashboardId, chart: "bar", x: chartX, y: target, agg: "mean" });
    assert.ok(chart.data.series[0].data.length >= 2, "the chart has bars");
    const indicator = await call("add_indicator", { dashboardId: dashboard.dashboardId, agg: "count" });
    assert.equal(indicator.data.value, quality.rows);
    const read = await call("get_dashboard", { dashboardId: dashboard.dashboardId });
    assert.equal(read.items.filter((item) => item.data.error).length, 0);
    assert.ok((await call("list_dashboards")).some((item) => item.id === dashboard.dashboardId));

    // Predictions
    const model = await call("train_model", { datasetId: example.datasetId, target });
    const inputs = Object.fromEntries(model.inputs.map((input) => [input.name, input.default]));
    const prediction = await call("predict_with_model", { modelId: model.modelId, inputs });
    assert.equal(typeof prediction.prediction, "number");
    const forecast = await call("forecast", { datasetId: example.datasetId, date, value: target, horizon: 3 });
    assert.equal(forecast.forecast.length, 3);

    // Export: the links must really work
    const links = await call("export_report", { dashboardId: dashboard.dashboardId });
    for (const link of [links.htmlDownload, links.preparedDataCsv]) assert.equal((await fetch(link)).status, 200, link);

    console.log(`ok  ${templateId}: ${quality.rows} rows, ${read.items.length} dashboard items, "${model.explanation[1]}"`);
  }

  // A mistake by the assistant gives an explained error, not a crash.
  const wrong = await client.callTool({ name: "inspect_quality", arguments: { datasetId: "does-not-exist" } });
  assert.ok(wrong.isError && wrong.content[0].text.includes("does not exist"));
  console.log("ok  unknown dataset is refused with an explanation");
} finally {
  for (const id of created) await fetch(`${base}/api/datasets/${id}`, { method: "DELETE" });
  await client.close();
}
console.log("MCP full flow passed on the three example datasets.");
