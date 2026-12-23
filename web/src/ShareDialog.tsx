import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Share, ShareRole, User } from "../../shared/types";
import { api } from "./api";

export function ShareDialog({ docId, onClose }: { docId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shares, setShares] = useState<Share[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    Promise.all([api.shares(docId), api.users(), api.me()]).then(
      ([s, all, me]) => {
        setShares(s);
        setUsers(all.filter((u) => u.id !== me.id));
      },
      (e) => setError(e.message),
    );
  }, [docId]);

  const apply = (change: Promise<Share[]>, after?: () => void) => {
    setError("");
    change.then(
      (s) => {
        setShares(s);
        after?.();
      },
      (e) => setError(e.message),
    );
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    apply(api.share(docId, email, role), () => setEmail(""));
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <h2>Share document</h2>
      <form onSubmit={submit}>
        <input
          type="email"
          required
          list="share-users"
          placeholder="Email of a user"
          aria-label="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <datalist id="share-users">
          {users.map((u) => <option key={u.id} value={u.email}>{u.name}</option>)}
        </datalist>
        <select aria-label="Permission" value={role} onChange={(e) => setRole(e.target.value as ShareRole)}>
          <option value="editor">Can edit</option>
          <option value="viewer">Can view</option>
        </select>
        <button className="primary">Share</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <h3>People with access</h3>
      {shares.length === 0 && <p className="muted">Only you.</p>}
      <ul className="shares">
        {shares.map((s) => (
          <li key={s.user.id}>
            <span>{s.user.name} <span className="muted small">{s.user.email}</span></span>
            <select
              aria-label={`Permission for ${s.user.name}`}
              value={s.role}
              onChange={(e) => apply(api.share(docId, s.user.email, e.target.value as ShareRole))}
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
            <button onClick={() => apply(api.unshare(docId, s.user.id))}>Remove</button>
          </li>
        ))}
      </ul>
      <button onClick={() => dialog.current?.close()}>Done</button>
    </dialog>
  );
}
