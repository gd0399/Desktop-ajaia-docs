import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";

export type SaveStatus = "saved" | "unsaved" | "saving" | "error" | "conflict" | "blocked";
type Patch = { title?: string; content?: object };

const DEBOUNCE_MS = 800;
const RETRY_MS = 5000;

/**
 * Debounced autosave with one request in flight at a time. Each save carries the
 * version it was based on, so the server can refuse to overwrite newer work.
 */
export function useAutosave(id: string, initialVersion: number) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const version = useRef(initialVersion);
  const pending = useRef<Patch | null>(null);
  const inflight = useRef<Promise<void> | null>(null);
  const timer = useRef<number>(undefined);
  const halted = useRef(false);

  const flush = useCallback(
    async (keepalive = false): Promise<void> => {
      window.clearTimeout(timer.current);
      while (inflight.current) await inflight.current;
      const patch = pending.current;
      if (!patch || halted.current) return;
      pending.current = null;
      setStatus("saving");

      const request = (async () => {
        try {
          const result = await api.update(id, { ...patch, version: version.current }, keepalive);
          version.current = result.version;
          setMessage("");
          setStatus(pending.current ? "unsaved" : "saved");
        } catch (e) {
          const err = e as ApiError;
          pending.current = { ...patch, ...pending.current };
          setMessage(err.message);
          if (err.status === 409) {
            halted.current = true;
            setStatus("conflict");
          } else if (err.status >= 400 && err.status < 500) {
            // Access revoked, session expired, too large: retrying will not help.
            setStatus("blocked");
          } else {
            setStatus("error");
            timer.current = window.setTimeout(() => void flush(), RETRY_MS);
          }
        }
      })();
      inflight.current = request;
      await request;
      inflight.current = null;
    },
    [id],
  );

  const queue = useCallback(
    (patch: Patch) => {
      pending.current = { ...pending.current, ...patch };
      if (halted.current) return;
      setStatus("unsaved");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!pending.current && !inflight.current) return;
      void flush(true);
      e.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      void flush();
    };
  }, [flush]);

  return { status, message, queue, flush };
}
