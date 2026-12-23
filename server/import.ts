import path from "node:path";
import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html/server";
import { marked } from "marked";
import mammoth from "mammoth";
import { extensions, LIMITS } from "../shared/extensions";
import { EMPTY_DOC } from "./content";
import { HttpError } from "./errors";

export interface Imported {
  title: string;
  content: JSONContent;
  warnings: string[];
}

export async function importFile(filename: string, data: Buffer): Promise<Imported> {
  const ext = path.extname(filename).toLowerCase();
  const title = path.basename(filename, path.extname(filename)).trim().slice(0, LIMITS.titleLength) || "Imported document";

  if (!(LIMITS.importTypes as readonly string[]).includes(ext)) {
    throw new HttpError(415, `Unsupported file type. Upload ${LIMITS.importTypes.join(", ")}.`);
  }
  if (data.length === 0) throw new HttpError(400, "That file is empty.");

  if (ext === ".txt") return { title, content: fromText(decodeUtf8(data)), warnings: [] };

  let html: string;
  if (ext === ".md") {
    html = await marked.parse(decodeUtf8(data));
  } else {
    try {
      html = (await mammoth.convertToHtml({ buffer: data })).value;
    } catch {
      throw new HttpError(400, "Could not read that .docx file. It may be damaged or not a Word document.");
    }
  }

  // Tell the user what the editor cannot keep, instead of dropping it silently.
  const warnings: string[] = [];
  if (/<img\b/i.test(html)) warnings.push("Images are not supported and were left out.");
  if (/<table\b/i.test(html)) warnings.push("Tables are not supported; their text was kept as paragraphs.");

  // generateJSON keeps only what the schema allows, so scripts and styles are discarded.
  const content = html.trim() ? generateJSON(html.replace(/<img\b[^>]*>/gi, ""), extensions) : EMPTY_DOC;
  return { title, content, warnings };
}

function decodeUtf8(data: Buffer): string {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (!text.includes("\0")) return text;
  } catch {
    // Fall through to the error below.
  }
  throw new HttpError(400, "That file does not look like UTF-8 text.");
}

/** Plain text maps to one paragraph per line; no markup is interpreted. */
function fromText(text: string): JSONContent {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  return {
    type: "doc",
    content: lines.map((line) =>
      line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" },
    ),
  };
}
