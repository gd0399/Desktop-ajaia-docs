import { getSchema, type JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { extensions, LIMITS } from "../shared/extensions";
import { HttpError } from "./errors";

const schema = getSchema(extensions);
const SAFE_HREF = /^(https?:|mailto:)/i;

export const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Rejects anything the editor itself could not have produced. */
export function validateContent(content: unknown): string {
  const json = JSON.stringify(content);
  if (!json || Buffer.byteLength(json) > LIMITS.contentBytes) {
    throw new HttpError(413, "Document is too large to save.");
  }
  try {
    const node = Node.fromJSON(schema, content);
    if (node.type.name !== "doc") throw new Error("root must be a doc");
    node.check();
    node.descendants((child) => {
      for (const mark of child.marks) {
        if (mark.type.name === "link" && !SAFE_HREF.test(String(mark.attrs.href ?? ""))) {
          throw new Error("unsafe link");
        }
      }
    });
    // Store the normalised form, which drops unknown attributes.
    return JSON.stringify(node.toJSON());
  } catch {
    throw new HttpError(400, "Document content is not valid.");
  }
}
