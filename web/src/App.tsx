import { useEffect, useState } from "react";
import type { User } from "../../shared/types";
import { api } from "./api";
import { DocumentList } from "./DocumentList";
import { EditorPage } from "./EditorPage";
import { Login } from "./Login";
import { navigate, usePath } from "./router";

export function App() {
  // undefined while we are still checking for an existing session.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [notices, setNotices] = useState<string[]>([]);
  const path = usePath();
  const docId = path.match(/^\/d\/([^/]+)$/)?.[1];

  useEffect(() => {
    api.me().then(setUser, () => setUser(null));
  }, []);

  if (user === undefined) return <p className="center muted">Loading…</p>;
  if (user === null) return <Login onSignIn={setUser} />;

  async function signOut() {
    await api.signOut();
    navigate("/");
    setUser(null);
  }

  return (
    <>
      <header className="topbar">
        <button className="brand" onClick={() => navigate("/")}>Ajaia Docs</button>
        <span className="spacer" />
        <span className="muted">Signed in as <strong>{user.name}</strong></span>
        <button onClick={signOut}>Switch user</button>
      </header>
      {notices.length > 0 && (
        <div className="banner" role="status">
          {notices.join(" ")} <button onClick={() => setNotices([])}>Dismiss</button>
        </div>
      )}
      {docId ? (
        <EditorPage key={docId} id={docId} />
      ) : (
        <DocumentList onImportWarnings={setNotices} />
      )}
    </>
  );
}
