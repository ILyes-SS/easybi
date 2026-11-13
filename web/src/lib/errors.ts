/**
 * An error whose message is written for the end user and safe to display.
 * Any other error is treated as a bug and shown as a generic message.
 */
export class UserError extends Error {}

/** Convert any thrown value into an HTTP response for the API routes. */
export function errorResponse(error: unknown): Response {
  if (error instanceof UserError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  console.error(error);
  return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}
