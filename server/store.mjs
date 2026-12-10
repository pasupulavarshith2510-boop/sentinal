import { DatabaseSync } from "node:sqlite";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { get, put } from "@vercel/blob";
const blobPath = "command-centre/hyderabad.sqlite";
const conflict = () =>
  Object.assign(
    new Error(
      "Another operator updated the simulation. Review the refreshed state and retry.",
    ),
    { status: 409 },
  );
export async function withState(fn) {
  const hosted = !!process.env.VERCEL;
  if (hosted && !process.env.BLOB_READ_WRITE_TOKEN)
    throw Object.assign(
      new Error(
        "Connect private Vercel Blob storage to persist the simulation.",
      ),
      { status: 503 },
    );
  const tmp = hosted ? mkdtempSync(join(tmpdir(), "sentinal-")) : null;
  const path = tmp
    ? join(tmp, "snapshot.sqlite")
    : resolve(process.env.SENTINAL_DB || "data/sentinal.sqlite");
  let db, etag;
  try {
    if (hosted) {
      const previous = await get(blobPath, {
        access: "private",
        useCache: false,
      });
      if (previous?.stream) {
        etag = previous.blob.etag;
        writeFileSync(
          path,
          Buffer.from(await new Response(previous.stream).arrayBuffer()),
        );
      }
    }
    mkdirSync(dirname(path), { recursive: true });
    db = new DatabaseSync(path);
    db.exec(
      "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS simulation (id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL, payload TEXT NOT NULL)",
    );
    const row = db
      .prepare("SELECT version,payload FROM simulation WHERE id=1")
      .get();
    const { state, save } = await fn(
      row ? JSON.parse(row.payload) : null,
      row?.version,
    );
    let version = row?.version;
    if (save) {
      version = randomUUID();
      const changes = row
        ? db
            .prepare(
              "UPDATE simulation SET version=?,payload=? WHERE id=1 AND version=?",
            )
            .run(version, JSON.stringify(state), row.version).changes
        : db
            .prepare("INSERT OR IGNORE INTO simulation VALUES(1,?,?)")
            .run(version, JSON.stringify(state)).changes;
      if (!changes) throw conflict();
      db.close();
      db = null;
      if (hosted) {
        try {
          await put(blobPath, readFileSync(path), {
            access: "private",
            allowOverwrite: !!etag,
            addRandomSuffix: false,
            ...(etag ? { ifMatch: etag } : {}),
            contentType: "application/vnd.sqlite3",
          });
        } catch (err) {
          if (/precondition|already exists/i.test(err.name + " " + err.message))
            throw conflict();
          throw err;
        }
      }
    }
    return { state, version };
  } finally {
    db?.close();
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}
