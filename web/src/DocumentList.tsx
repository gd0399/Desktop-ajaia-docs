import { useCallback, useEffect, useRef, useState } from "react";
import { LIMITS } from "../../shared/extensions";
import type { DocSummary } from "../../shared/types";
import { api } from "./api";
import { navigate } from "./router";

export function DocumentList({ onImportWarnings }: { onImportWarnings: (w: string[]) => void }) {
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    api.list().then(setDocs, (e) => setError(e.message));
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const createDoc = () => run(async () => navigate(`/d/${(await api.create()).id}`));

  const importFile = (file: File) =>
    run(async () => {
      // Checked on the server too; this just answers faster.
      if (file.size > LIMITS.uploadBytes) throw new Error(`File is larger than ${LIMITS.uploadBytes / 1_000_000} MB.`);
      const { doc, warnings } = await api.importFile(file);
      onImportWarnings(warnings);
      navigate(`/d/${doc.id}`);
    });

  const owned = docs?.filter((d) => d.role === "owner") ?? [];
  const shared = docs?.filter((d) => d.role !== "owner") ?? [];

  return (
    <main className="page">
      <div className="actions">
        <button className="primary" disabled={busy} onClick={createDoc}>New document</button>
        <button disabled={busy} onClick={() => fileInput.current?.click()}>Import file</button>
        <span className="muted small">
          {LIMITS.importTypes.join(", ")} · up to {LIMITS.uploadBytes / 1_000_000} MB
        </span>
        <input
          ref={fileInput}
          type="file"
          accept={LIMITS.importTypes.join(",")}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) importFile(file);
          }}
        />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!docs && !error && <p className="muted">Loading documents…</p>}
      {docs && (
        <>
          <Section title="My documents" docs={owned} empty="No documents yet. Create one or import a file." />
          <Section title="Shared with me" docs={shared} empty="Nothing has been shared with you yet." />
        </>
      )}
    </main>
  );
}

function Section({ title, docs, empty }: { title: string; docs: DocSummary[]; empty: string }) {
  return (
    <section>
      <h2>{title}</h2>
      {docs.length === 0 && <p className="muted">{empty}</p>}
      <ul className="doclist">
        {docs.map((d) => (
          <li key={d.id}>
            <a
              href={`/d/${d.id}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                navigate(`/d/${d.id}`);
              }}
            >
              <span className="doctitle">{d.title}</span>
              {d.role === "owner" ? (
                d.sharedWithCount > 0 && <span className="badge">Shared with {d.sharedWithCount}</span>
              ) : (
                <span className="badge">{d.ownerName} · can {d.role === "editor" ? "edit" : "view"}</span>
              )}
              <span className="muted small">
                Edited {new Date(d.updatedAt).toLocaleString()} by {d.updatedByName}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
