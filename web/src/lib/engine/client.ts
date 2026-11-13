import { UserError } from "@/lib/errors";
import type { QualityReport } from "./types";

const ENGINE_URL = process.env.ENGINE_URL ?? "http://localhost:8000";

/** True if the Python engine answers. Used for the status badge in the header. */
export async function isEngineOnline(): Promise<boolean> {
  try {
    return (await fetch(`${ENGINE_URL}/health`)).ok;
  } catch {
    return false;
  }
}

/**
 * Ask the engine to read a file and describe it (types, roles, quality, preview).
 * @param options import overrides (separator, encoding); empty means "detect".
 * @throws UserError with the engine's explanation when the file is unreadable.
 */
export async function profileFile(
  content: Uint8Array<ArrayBuffer>,
  fileName: string,
  options: object = {},
): Promise<QualityReport> {
  const form = new FormData();
  form.append("file", new Blob([content]), fileName);
  form.append("options", JSON.stringify(options));

  let response: Response;
  try {
    response = await fetch(`${ENGINE_URL}/profile`, { method: "POST", body: form });
  } catch {
    throw new UserError("The analysis engine is not running. Start it and try again.");
  }
  const body = await response.json();
  if (response.status === 422) throw new UserError(body.detail);
  if (!response.ok) throw new Error(`Engine error ${response.status}: ${JSON.stringify(body)}`);
  return body;
}
