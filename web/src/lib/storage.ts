import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// ponytail: files live on the local disk. To deploy as a SaaS, reimplement
// these three functions on object storage (S3, Vercel Blob); nothing else changes.
const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR ?? "../storage");

/**
 * Store a file and return its storage key.
 * The key is a random name: the user's file name is never used as a path,
 * so a name like "../../etc/passwd" cannot escape the storage folder.
 */
export async function saveFile(content: Uint8Array, extension: string): Promise<string> {
  const key = `${randomUUID()}.${extension}`;
  await mkdir(STORAGE_DIR, { recursive: true });
  await writeFile(path.join(STORAGE_DIR, key), content);
  return key;
}

/** Read back a stored file. */
export function readStoredFile(key: string): Promise<Buffer> {
  return readFile(path.join(STORAGE_DIR, path.basename(key)));
}

/** Delete a stored file (no error if it is already gone). */
export function deleteStoredFile(key: string): Promise<void> {
  return rm(path.join(STORAGE_DIR, path.basename(key)), { force: true });
}
