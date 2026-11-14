import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerDashboardTools } from "./tools/dashboards";
import { registerDatasetTools } from "./tools/datasets";
import { registerPredictionTools } from "./tools/predictions";

/**
 * Build the MCP server: the app's features, offered as tools an AI assistant
 * (Claude, ChatGPT...) can call. Every tool calls the same service functions
 * as the web interface, so an assistant can do exactly what a user can.
 *
 * @param baseUrl address of this app, used to build the links given back to the user.
 */
export function createMcpServer(baseUrl: string): McpServer {
  const server = new McpServer(
    { name: "pybi-studio", version: "1.0.0" },
    {
      instructions:
        "PyBI Studio explores data files for non-programmers. Typical flow: list_datasets (or create_example) -> inspect_quality -> " +
        "apply_preparation_step for each issue -> create_dashboard -> get_dashboard to read the numbers -> train_model / forecast. " +
        "Explain results in plain language and give the user the `page` links so they can see the charts.",
    },
  );
  registerDatasetTools(server, baseUrl);
  registerDashboardTools(server, baseUrl);
  registerPredictionTools(server, baseUrl);
  return server;
}
