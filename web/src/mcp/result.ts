import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { UserError } from "@/lib/errors";

/**
 * Run the body of an MCP tool and turn what it returns into an MCP answer.
 * - The value is sent as JSON text, which assistants read well.
 * - A UserError becomes an error answer carrying its message, so the
 *   assistant can explain the problem to the user or try something else.
 * - Any other error is a bug: it is logged and reported without details.
 */
export async function answer(body: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return { content: [{ type: "text", text: JSON.stringify(await body(), null, 1) }] };
  } catch (error) {
    if (!(error instanceof UserError)) console.error(error);
    const message = error instanceof UserError ? error.message : "Something went wrong inside PyBI Studio.";
    return { isError: true, content: [{ type: "text", text: message }] };
  }
}
