import { errorResponse, UserError } from "@/lib/errors";
import { createWorkflow, importDataset } from "@/lib/services/datasets";

/**
 * POST /api/datasets — create a workflow. Returns { id }.
 * As a form with a "file" field: import that file (the workflow starts with it).
 * As JSON { name }: an empty workflow, whose first file is uploaded on its canvas.
 */
export async function POST(request: Request) {
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = await request.json();
      if (typeof body?.name !== "string") throw new UserError("Please give the workflow a name.");
      return Response.json({ id: (await createWorkflow(body.name)).id }, { status: 201 });
    }
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new UserError("No file was received.");
    const dataset = await importDataset(file);
    return Response.json({ id: dataset.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
