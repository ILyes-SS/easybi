import { errorResponse } from "@/lib/errors";
import { runAutomation } from "@/lib/services/automation";

/** POST /api/automation — look for changed files and due reports now. Returns { updated, reports }. */
export async function POST() {
  try {
    return Response.json(await runAutomation());
  } catch (error) {
    return errorResponse(error);
  }
}
