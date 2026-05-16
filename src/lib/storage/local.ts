import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Storage, StorageObject } from "./types";

const ROOT = path.resolve(process.cwd(), ".uploads");

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "file";
}

export class LocalStorage implements Storage {
  async put({
    tenantId,
    filename,
    mimeType,
    bytes,
  }: {
    tenantId: string;
    filename: string;
    mimeType: string;
    bytes: Uint8Array;
  }): Promise<StorageObject> {
    const id = randomUUID();
    const clean = sanitizeFilename(filename);
    const relKey = path.join("tenants", tenantId, `${id}_${clean}`);
    const full = path.join(ROOT, relKey);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, bytes);
    return {
      key: relKey,
      filename: clean,
      mimeType,
      sizeBytes: bytes.byteLength,
    };
  }

  async read(key: string): Promise<Uint8Array> {
    const full = path.join(ROOT, key);
    const buf = await readFile(full);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  async remove(key: string): Promise<void> {
    const full = path.join(ROOT, key);
    await rm(full, { force: true });
  }
}

let _singleton: Storage | null = null;

export function getStorage(): Storage {
  if (!_singleton) _singleton = new LocalStorage();
  return _singleton;
}
