import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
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
export async function deleteStoredFile(key: string): Promise<void> {
  if (!key) return; // a workflow that never received a file: nothing stored (and "" would name the folder itself)
  await rm(filePath(key), { force: true });
}

// The inbox: a folder where new versions of files are dropped (by hand, by a
// script, by a shared drive). A dataset can watch one of its files; see
// src/lib/services/automation.ts.
const INBOX_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.INBOX_DIR ?? "../inbox");

/** The names of the files waiting in the inbox (an empty list if the folder does not exist yet). */
export async function listInbox(): Promise<string[]> {
  await mkdir(INBOX_DIR, { recursive: true });
  return (await readdir(INBOX_DIR, { withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => entry.name);
}

/** Read a file of the inbox, or null if it is not there. `basename` keeps the name inside the inbox folder. */
export async function readInboxFile(name: string): Promise<Buffer | null> {
  return readFile(path.join(/*turbopackIgnore: true*/ INBOX_DIR, path.basename(name))).catch(() => null);
}
