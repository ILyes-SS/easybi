import { errorResponse, UserError } from "@/lib/errors";
import { importDataset } from "@/lib/services/datasets";

/** POST /api/datasets — upload a file (form field "file") and import it. */
export async function POST(request: Request) {
  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new UserError("No file was received.");
    const dataset = await importDataset(file);
    return Response.json({ id: dataset.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
