import { timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "@/mcp/server";

/** True if the request may use the MCP server: always when no MCP_TOKEN is set, otherwise only with that token. */
function isAllowed(request: Request): boolean {
  const token = process.env.MCP_TOKEN;
  if (!token) return true;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  // timingSafeEqual: comparing in constant time gives no hint about how much of the token was right.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * POST /api/mcp — the MCP endpoint (Streamable HTTP transport).
 * Stateless: each request gets a fresh server and a plain JSON answer, which
 * suits tools that are simple question/answer calls.
 */
export async function POST(request: Request) {
  if (!isAllowed(request)) return new Response("Unauthorized", { status: 401 });
  const server = createMcpServer(new URL(request.url).origin);
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}

/** GET would open a stream for server-initiated messages, which this server never sends. */
export function GET() {
  return Response.json({ error: "This MCP server only answers POST requests." }, { status: 405, headers: { Allow: "POST" } });
}
