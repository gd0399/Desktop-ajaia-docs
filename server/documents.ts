import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { Router, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { LIMITS } from "../shared/extensions";
import type { Doc, DocSummary, Role, Share, User } from "../shared/types";
import { EMPTY_DOC, validateContent } from "./content";
import { HttpError } from "./errors";
import { importFile } from "./import";

const title = z
  .string()
  .trim()
  .min(1, "Title cannot be empty.")
  .max(LIMITS.titleLength, `Title must be ${LIMITS.titleLength} characters or fewer.`);

const createBody = z.object({ title: title.optional() });
const updateBody = z
  .object({ title: title.optional(), content: z.unknown().optional(), version: z.number().int() })
  .refine((b) => b.title !== undefined || b.content !== undefined, "Nothing to update.");
const shareBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  role: z.enum(["editor", "viewer"]),
});

// Every read goes through this query, so a document is only ever visible to
// its owner or someone it has been shared with.
const VISIBLE = `
  SELECT d.id, d.title, d.content, d.version, d.updated_at,
         o.name AS owner_name, e.name AS updated_by_name,
         CASE WHEN d.owner_id = :me THEN 'owner' ELSE s.role END AS role,
         (SELECT COUNT(*) FROM shares x WHERE x.document_id = d.id) AS shared_count
  FROM documents d
  JOIN users o ON o.id = d.owner_id
  JOIN users e ON e.id = d.updated_by
  LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = :me
  WHERE (d.owner_id = :me OR s.user_id IS NOT NULL)`;

function toSummary(row: Row): DocSummary {
  return {
    id: String(row.id),
    title: String(row.title),
    role: row.role as Role,
    ownerName: String(row.owner_name),
    updatedAt: String(row.updated_at),
    updatedByName: String(row.updated_by_name),
    sharedWithCount: Number(row.shared_count),
  };
}

export function documentRoutes(db: Client): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.uploadBytes, files: 1 },
    defParamCharset: "utf8",
  });
  const me = (res: Response) => res.locals.user as User;

  async function load(id: string, userId: string): Promise<Doc> {
    const result = await db.execute({ sql: `${VISIBLE} AND d.id = :id`, args: { me: userId, id } });
    const row = result.rows[0];
    // 404 rather than 403, so document ids cannot be probed.
    if (!row) throw new HttpError(404, "Document not found, or you no longer have access.");
    return { ...toSummary(row), content: JSON.parse(String(row.content)), version: Number(row.version) };
  }

  async function loadOwned(id: string, userId: string): Promise<Doc> {
    const doc = await load(id, userId);
    if (doc.role !== "owner") throw new HttpError(403, "Only the owner can do that.");
    return doc;
  }

  async function create(userId: string, docTitle: string, content: string): Promise<Doc> {
    const id = randomUUID();
    await db.execute({
      sql: `INSERT INTO documents (id, owner_id, title, content, updated_at, updated_by)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [id, userId, docTitle, content, new Date().toISOString(), userId],
    });
    return load(id, userId);
  }

  router.get("/", async (_req, res) => {
    const result = await db.execute({ sql: `${VISIBLE} ORDER BY d.updated_at DESC`, args: { me: me(res).id } });
    res.json(result.rows.map(toSummary));
  });

  router.post("/", async (req, res) => {
    const body = createBody.parse(req.body ?? {});
    res.status(201).json(await create(me(res).id, body.title ?? "Untitled document", validateContent(EMPTY_DOC)));
  });

  router.post("/import", upload.single("file"), async (req, res) => {
    if (!req.file) throw new HttpError(400, "Choose a file to upload.");
    const imported = await importFile(req.file.originalname, req.file.buffer);
    const doc = await create(me(res).id, imported.title, validateContent(imported.content));
    res.status(201).json({ doc, warnings: imported.warnings });
  });

  router.get("/:id", async (req, res) => {
    res.json(await load(req.params.id, me(res).id));
  });

  router.patch("/:id", async (req, res) => {
    const body = updateBody.parse(req.body);
    const doc = await load(req.params.id, me(res).id);
    if (doc.role === "viewer") throw new HttpError(403, "You have view-only access to this document.");

    const content = body.content === undefined ? null : validateContent(body.content);
    // Compare-and-swap on version: a stale editor gets 409 instead of
    // silently overwriting someone else's work.
    const result = await db.execute({
      sql: `UPDATE documents
            SET title = COALESCE(?, title), content = COALESCE(?, content),
                version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?`,
      args: [body.title ?? null, content, new Date().toISOString(), me(res).id, doc.id, body.version],
    });
    if (result.rowsAffected === 0) {
      const current = await load(doc.id, me(res).id);
      throw new HttpError(409, `${current.updatedByName} saved a newer version of this document.`);
    }
    const saved = await load(doc.id, me(res).id);
    res.json({ version: saved.version, updatedAt: saved.updatedAt, title: saved.title });
  });

  router.delete("/:id", async (req, res) => {
    const doc = await loadOwned(req.params.id, me(res).id);
    await db.batch(
      [
        { sql: "DELETE FROM shares WHERE document_id = ?", args: [doc.id] },
        { sql: "DELETE FROM documents WHERE id = ?", args: [doc.id] },
      ],
      "write",
    );
    res.status(204).end();
  });

  async function listShares(documentId: string): Promise<Share[]> {
    const result = await db.execute({
      sql: `SELECT u.id, u.name, u.email, s.role FROM shares s
            JOIN users u ON u.id = s.user_id WHERE s.document_id = ? ORDER BY u.name`,
      args: [documentId],
    });
    return result.rows.map((r) => ({
      user: { id: String(r.id), name: String(r.name), email: String(r.email) },
      role: r.role as Share["role"],
    }));
  }

  router.get("/:id/shares", async (req, res) => {
    const doc = await loadOwned(req.params.id, me(res).id);
    res.json(await listShares(doc.id));
  });

  router.put("/:id/shares", async (req, res) => {
    const body = shareBody.parse(req.body);
    const doc = await loadOwned(req.params.id, me(res).id);
    const user = (await db.execute({ sql: "SELECT id FROM users WHERE email = ?", args: [body.email] })).rows[0];
    if (!user) throw new HttpError(404, "No user with that email address.");
    if (user.id === me(res).id) throw new HttpError(400, "You already own this document.");
    await db.execute({
      sql: `INSERT INTO shares (document_id, user_id, role) VALUES (?, ?, ?)
            ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`,
      args: [doc.id, String(user.id), body.role],
    });
    res.json(await listShares(doc.id));
  });

  router.delete("/:id/shares/:userId", async (req, res) => {
    const doc = await loadOwned(req.params.id, me(res).id);
    await db.execute({
      sql: "DELETE FROM shares WHERE document_id = ? AND user_id = ?",
      args: [doc.id, req.params.userId],
    });
    res.json(await listShares(doc.id));
  });

  return router;
}
