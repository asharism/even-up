import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

/** Opens the database file, creating it and applying any new migrations. */
export function openDb(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = drizzle(new Database(file));
  db.$client.pragma("foreign_keys = ON");
  migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
}

export type Db = ReturnType<typeof openDb>;

// Survives hot reloads in development, which re-run this module.
const cache = globalThis as typeof globalThis & { evenUpDb?: Db };

/** Opened on first use, not on import, so `next build` never touches the data file. */
export function getDb(): Db {
  return (cache.evenUpDb ??= openDb(
    process.env.EVEN_UP_DB || path.join(process.cwd(), "data", "even-up.db"),
  ));
}
