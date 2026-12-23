import type { Doc, DocSummary, Share, ShareRole, User } from "../../shared/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${url}`, {
      method,
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
      ...init,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status}).`);
  return data as T;
}

export const api = {
  users: () => call<User[]>("GET", "/users"),
  me: () => call<User>("GET", "/me"),
  signIn: (userId: string) => call<User>("POST", "/session", { userId }),
  signOut: () => call<void>("DELETE", "/session"),
  list: () => call<DocSummary[]>("GET", "/documents"),
  get: (id: string) => call<Doc>("GET", `/documents/${id}`),
  create: (title?: string) => call<Doc>("POST", "/documents", { title }),
  update: (id: string, patch: { title?: string; content?: object; version: number }, keepalive = false) =>
    call<{ version: number }>("PATCH", `/documents/${id}`, patch, { keepalive }),
  remove: (id: string) => call<void>("DELETE", `/documents/${id}`),
  importFile: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return call<{ doc: Doc; warnings: string[] }>("POST", "/documents/import", form);
  },
  shares: (id: string) => call<Share[]>("GET", `/documents/${id}/shares`),
  share: (id: string, email: string, role: ShareRole) =>
    call<Share[]>("PUT", `/documents/${id}/shares`, { email, role }),
  unshare: (id: string, userId: string) => call<Share[]>("DELETE", `/documents/${id}/shares/${userId}`),
};
