import { existsSync } from "node:fs";
import path from "node:path";
import type { Client } from "@libsql/client";
import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { LIMITS } from "../shared/extensions";
import { endSession, requireUser, startSession } from "./auth";
import { documentRoutes } from "./documents";
import { HttpError } from "./errors";

export function createApp(db: Client) {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" });
    next();
  });
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => void res.json({ ok: true }));

  app.get("/api/users", async (_req, res) => {
    res.json((await db.execute("SELECT id, name, email FROM users ORDER BY name")).rows);
  });

  app.post("/api/session", async (req, res) => {
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const user = (await db.execute({ sql: "SELECT id, name, email FROM users WHERE id = ?", args: [userId] })).rows[0];
    if (!user) throw new HttpError(404, "Unknown user.");
    startSession(res, userId);
    res.json(user);
  });

  app.delete("/api/session", (_req, res) => {
    endSession(res);
    res.status(204).end();
  });

  app.get("/api/me", requireUser(db), (_req, res) => void res.json(res.locals.user));
  app.use("/api/documents", requireUser(db), documentRoutes(db));
  app.use("/api", () => {
    throw new HttpError(404, "Not found.");
  });

  const dist = path.resolve(import.meta.dirname, "../dist");
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get("/{*path}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...err.extra });
    } else if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0]?.message ?? "Invalid request." });
    } else if (err instanceof multer.MulterError) {
      const tooBig = err.code === "LIMIT_FILE_SIZE";
      res.status(tooBig ? 413 : 400).json({
        error: tooBig ? `File is larger than ${LIMITS.uploadBytes / 1_000_000} MB.` : "Upload one file at a time.",
      });
    } else if (err?.type === "entity.too.large") {
      res.status(413).json({ error: "Document is too large to save." });
    } else if (err?.type === "entity.parse.failed") {
      res.status(400).json({ error: "Request body is not valid JSON." });
    } else {
      console.error(err);
      res.status(500).json({ error: "Something went wrong on our side." });
    }
  };
  app.use(onError);
  return app;
}
