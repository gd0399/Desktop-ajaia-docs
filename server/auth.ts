// Demo-grade auth: pick a seeded account, get a signed HttpOnly cookie.
// Identity is mocked on purpose; authorization in documents.ts is real.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Client } from "@libsql/client";
import type { Request, Response, NextFunction } from "express";
import type { User } from "../shared/types";
import { HttpError } from "./errors";

const COOKIE = "session";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production");
  }
  return devSecret;
}
const devSecret = randomBytes(32).toString("hex");

const sign = (value: string) => createHmac("sha256", secret()).update(value).digest("base64url");

export function startSession(res: Response, userId: string): void {
  const payload = `${userId}.${Date.now() + MAX_AGE_MS}`;
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && res.req.secure,
    maxAge: MAX_AGE_MS,
  });
}

export function endSession(res: Response): void {
  res.clearCookie(COOKIE);
}

function readSession(req: Request): string | null {
  const raw = req.headers.cookie
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!raw) return null;
  const [userId, expires, signature] = decodeURIComponent(raw).split(".");
  if (!signature) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}`));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return Number(expires) > Date.now() ? userId : null;
}

export function requireUser(db: Client) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = readSession(req);
    const row = userId
      ? (await db.execute({ sql: "SELECT id, name, email FROM users WHERE id = ?", args: [userId] })).rows[0]
      : undefined;
    if (!row) throw new HttpError(401, "Please sign in.");
    res.locals.user = { id: row.id, name: row.name, email: row.email } as User;
    next();
  };
}
