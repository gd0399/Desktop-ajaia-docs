import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { extensions, LIMITS } from "../../shared/extensions";
import type { Doc } from "../../shared/types";
import { api } from "./api";
import { navigate } from "./router";
import { ShareDialog } from "./ShareDialog";
import { Toolbar } from "./Toolbar";
import { useAutosave, type SaveStatus } from "./useAutosave";

export function EditorPage({ id }: { id: string }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [error, setError] = useState("");
  // Bumping this remounts the editor with a fresh copy from the server.
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    api.get(id).then(
      (d) => !cancelled && setDoc(d),
      (e) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [id, reload]);

  if (error) {
    return (
      <main className="page">
        <p className="error" role="alert">{error}</p>
        <button onClick={() => navigate("/")}>Back to documents</button>
      </main>
    );
  }
  if (!doc) return <p className="center muted">Opening document…</p>;
  return <DocumentEditor key={reload} doc={doc} onReload={() => setReload((n) => n + 1)} />;
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "All changes saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  error: "Save failed, retrying",
  conflict: "Not saved: newer version exists",
  blocked: "Not saved",
};

function DocumentEditor({ doc, onReload }: { doc: Doc; onReload: () => void }) {
  const canEdit = doc.role !== "viewer";
  const [title, setTitle] = useState(doc.title);
  const [sharing, setSharing] = useState(false);
  const [actionError, setActionError] = useState("");
  const { status, message, queue, flush } = useAutosave(doc.id, doc.version);

  const editor = useEditor({
    extensions,
    content: doc.content,
    editable: canEdit,
    editorProps: { attributes: { class: "prose", "aria-label": "Document body" } },
    onUpdate: ({ editor }) => queue({ content: editor.getJSON() }),
  });

  async function back() {
    await flush();
    navigate("/");
  }

  async function saveCopy() {
    try {
      const copy = await api.create(`${title.trim() || doc.title} (my copy)`.slice(0, LIMITS.titleLength));
      await api.update(copy.id, { content: editor.getJSON(), version: copy.version });
      navigate(`/d/${copy.id}`);
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${title}" for everyone? This cannot be undone.`)) return;
    try {
      await api.remove(doc.id);
      navigate("/");
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  return (
    <main className="page">
      <div className="docbar">
        <button onClick={back}>← Documents</button>
        <input
          className="title"
          aria-label="Document title"
          value={title}
          maxLength={LIMITS.titleLength}
          readOnly={!canEdit}
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) queue({ title: e.target.value });
          }}
          // An empty title is never saved; restore the last one on blur.
          onBlur={() => !title.trim() && setTitle(doc.title)}
          onKeyDown={(e) => e.key === "Enter" && editor.commands.focus()}
        />
        {canEdit && <span className={`status ${status}`} role="status">{STATUS_TEXT[status]}</span>}
        {doc.role === "owner" && (
          <>
            <button className="primary" onClick={() => setSharing(true)}>Share</button>
            <button onClick={remove}>Delete</button>
          </>
        )}
      </div>

      {doc.role !== "owner" && (
        <p className="banner">
          Shared by <strong>{doc.ownerName}</strong>. You can {canEdit ? "edit" : "view but not edit"} this document.
        </p>
      )}
      {status === "conflict" && (
        <div className="banner warn" role="alert">
          {message} Your changes are still on screen.{" "}
          <button onClick={saveCopy}>Save mine as a copy</button>{" "}
          <button onClick={onReload}>Discard mine and load latest</button>
        </div>
      )}
      {(status === "blocked" || status === "error") && <p className="error" role="alert">{message}</p>}
      {actionError && <p className="error" role="alert">{actionError}</p>}

      {canEdit && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="sheet" />
      {sharing && <ShareDialog docId={doc.id} onClose={() => setSharing(false)} />}
    </main>
  );
}
