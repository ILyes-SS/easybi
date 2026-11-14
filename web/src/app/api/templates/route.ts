import { errorResponse, UserError } from "@/lib/errors";
import { createFromTemplate } from "@/lib/services/templates";

/** POST /api/templates — create a dataset and dashboard from a template. Body: { templateId }. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.templateId !== "string") throw new UserError("No template was chosen.");
    const dashboard = await createFromTemplate(body.templateId);
    return Response.json({ id: dashboard.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
