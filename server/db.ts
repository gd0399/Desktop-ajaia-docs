import { mkdirSync } from "node:fs";
import { createClient, type Client } from "@libsql/client";

// Seeded demo accounts. There is deliberately no sign-up flow.
export const SEED_USERS = [
  { id: "u_alice", name: "Alice Chen", email: "alice@example.com" },
  { id: "u_bob", name: "Bob Martinez", email: "bob@example.com" },
  { id: "u_carol", name: "Carol Okafor", email: "carol@example.com" },
];

export async function openDb(url = process.env.DATABASE_URL || "file:./data/app.db"): Promise<Client> {
  if (url.startsWith("file:./data/")) mkdirSync("data", { recursive: true });
  const db = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });

  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
         id TEXT PRIMARY KEY,
         name TEXT NOT NULL,
         email TEXT NOT NULL UNIQUE
       )`,
      `CREATE TABLE IF NOT EXISTS documents (
         id TEXT PRIMARY KEY,
         owner_id TEXT NOT NULL REFERENCES users(id),
         title TEXT NOT NULL,
         content TEXT NOT NULL,
         version INTEGER NOT NULL DEFAULT 1,
         updated_at TEXT NOT NULL,
         updated_by TEXT NOT NULL REFERENCES users(id)
       )`,
      `CREATE TABLE IF NOT EXISTS shares (
         document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
         user_id TEXT NOT NULL REFERENCES users(id),
         role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
         PRIMARY KEY (document_id, user_id)
       )`,
      ...SEED_USERS.map((u) => ({
        sql: "INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)",
        args: [u.id, u.name, u.email],
      })),
    ],
    "write",
  );
  return db;
}
