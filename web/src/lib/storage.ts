import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// ponytail: files live on the local disk. To deploy as a SaaS, reimplement
// these three functions on object storage (S3, Vercel Blob); nothing else changes.
const STORAGE_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "../storage");

/** Full path of a stored file. `basename` strips any folder part, so a key cannot point outside the storage folder. */
function filePath(key: string): string {
  // turbopackIgnore: the folder is only known when the app runs, so the bundler must not try to trace it.
  return path.join(/*turbopackIgnore: true*/ STORAGE_DIR, path.basename(key));
}

/**
 * Store a file and return its storage key.
 * The key is a random name: the user's file name is never used as a path,
 * so a name like "../../etc/passwd" cannot escape the storage folder.
 */
export async function saveFile(content: Uint8Array, extension: string): Promise<string> {
  const key = `${randomUUID()}.${extension}`;
  await mkdir(STORAGE_DIR, { recursive: true });
  await writeFile(filePath(key), content);
  return key;
}

/** Read back a stored file. */
export function readStoredFile(key: string): Promise<Buffer> {
  return readFile(filePath(key));
}

/** Delete a stored file (no error if it is already gone). */
export function deleteStoredFile(key: string): Promise<void> {
  return rm(filePath(key), { force: true });
}
