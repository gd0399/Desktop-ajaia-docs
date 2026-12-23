import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { openDb } from "../server/db";

const dir = mkdtempSync(path.join(tmpdir(), "ajaia-"));
const url = `file:${path.join(dir, "test.db")}`;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  app = createApp(await openDb(url));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function signIn(userId: string) {
  const agent = request.agent(app);
  await agent.post("/api/session").send({ userId }).expect(200);
  return agent;
}

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text, marks: [{ type: "bold" }] }] }],
});

describe("sharing and access control", () => {
  it("enforces owner, editor, viewer and outsider permissions", async () => {
    const [alice, bob, carol] = await Promise.all(["u_alice", "u_bob", "u_carol"].map(signIn));
    const { body: created } = await alice.post("/api/documents").send({ title: "Plan" }).expect(201);
    const at = `/api/documents/${created.id}`;

    // Not shared yet: invisible to others.
    await bob.get(at).expect(404);
    await bob.patch(at).send({ title: "Hijack", version: 1 }).expect(404);

    await alice.put(`${at}/shares`).send({ email: "BOB@example.com", role: "viewer" }).expect(200);
    const viewed = await bob.get(at).expect(200);
    expect(viewed.body.role).toBe("viewer");
    await bob.patch(at).send({ content: doc("nope"), version: 1 }).expect(403);

    await alice.put(`${at}/shares`).send({ email: "bob@example.com", role: "editor" }).expect(200);
    await bob.patch(at).send({ content: doc("from bob"), version: 1 }).expect(200);
    await bob.put(`${at}/shares`).send({ email: "carol@example.com", role: "editor" }).expect(403);
    await bob.delete(at).expect(403);
    await carol.get(at).expect(404);
    expect((await carol.get("/api/documents")).body).toEqual([]);

    await alice.delete(`${at}/shares/u_bob`).expect(200);
    await bob.get(at).expect(404);
  });

  it("requires a valid session", async () => {
    await request(app).get("/api/documents").expect(401);
    await request(app).get("/api/documents").set("Cookie", "session=u_alice.9999999999999.forged").expect(401);
  });
});

describe("saving", () => {
  it("persists formatting across a database reopen and rejects stale writes", async () => {
    const alice = await signIn("u_alice");
    const { body: created } = await alice.post("/api/documents").send({}).expect(201);
    const at = `/api/documents/${created.id}`;

    await alice.patch(at).send({ content: doc("first"), version: 1 }).expect(200);
    const stale = await alice.patch(at).send({ content: doc("stale"), version: 1 }).expect(409);
    expect(stale.body.error).toMatch(/newer version/);

    app = createApp(await openDb(url));
    const reopened = await (await signIn("u_alice")).get(at).expect(200);
    expect(reopened.body.content).toEqual(doc("first"));
  });

  it("rejects invalid titles, content and unsafe links", async () => {
    const alice = await signIn("u_alice");
    const { body: created } = await alice.post("/api/documents").send({}).expect(201);
    const at = `/api/documents/${created.id}`;

    await alice.patch(at).send({ title: "   ", version: 1 }).expect(400);
    await alice.patch(at).send({ content: { type: "doc", content: [{ type: "iframe" }] }, version: 1 }).expect(400);
    const link = doc("x");
    link.content[0].content[0].marks = [{ type: "link", attrs: { href: "javascript:alert(1)" } } as never];
    await alice.patch(at).send({ content: link, version: 1 }).expect(400);
  });
});

describe("file import", () => {
  const upload = async (name: string, body: string | Buffer) =>
    (await signIn("u_alice")).post("/api/documents/import").attach("file", Buffer.from(body), name);

  it("turns markdown into headings, lists and marks, dropping scripts", async () => {
    const res = await upload("Notes.md", "# Title\n\n- **one**\n- two\n\n<script>alert(1)</script>\n\n![x](y.png)");
    expect(res.status).toBe(201);
    expect(res.body.doc.title).toBe("Notes");
    const types = res.body.doc.content.content.map((n: { type: string }) => n.type);
    expect(types.slice(0, 2)).toEqual(["heading", "bulletList"]);
    expect(JSON.stringify(res.body.doc.content)).toContain('"bold"');
    expect(JSON.stringify(res.body.doc.content)).not.toContain("alert");
    expect(res.body.warnings).toHaveLength(1);
  });

  it("keeps plain text literal", async () => {
    const res = await upload("raw.txt", "# not a heading\r\n<b>literal</b>\n");
    expect(res.body.doc.content.content.map((n: any) => n.content[0].text)).toEqual(["# not a heading", "<b>literal</b>"]);
  });

  it("rejects unsupported, oversized, binary and damaged files", async () => {
    expect((await upload("a.pdf", "x")).status).toBe(415);
    expect((await upload("a.txt", Buffer.alloc(1_000_001, "a"))).status).toBe(413);
    expect((await upload("a.txt", Buffer.from([0xff, 0xfe, 0x00]))).status).toBe(400);
    expect((await upload("a.docx", "not a zip")).status).toBe(400);
  });
});
