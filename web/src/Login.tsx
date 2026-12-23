import { useEffect, useState } from "react";
import type { User } from "../../shared/types";
import { api } from "./api";

export function Login({ onSignIn }: { onSignIn: (user: User) => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.users().then(setUsers, (e) => setError(e.message));
  }, []);

  return (
    <main className="login">
      <h1>Ajaia Docs</h1>
      <p className="muted">Demo sign-in: choose a seeded account. No password needed.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {users.map((u) => (
        <button key={u.id} className="account" onClick={() => api.signIn(u.id).then(onSignIn, (e) => setError(e.message))}>
          <strong>{u.name}</strong>
          <span className="muted">{u.email}</span>
        </button>
      ))}
      <p className="muted small">To test sharing, sign in as a second user in a private window.</p>
    </main>
  );
}
