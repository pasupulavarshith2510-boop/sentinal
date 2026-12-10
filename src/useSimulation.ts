import { useCallback, useEffect, useRef, useState } from "react";
import type { Run, State } from "./types";

async function snapshot(options?: RequestInit): Promise<State> {
  const response = await fetch("/api", { cache: "no-store", ...options });
  const data = await response.json();
  if (!response.ok)
    throw Error(
      typeof data?.error === "string"
        ? data.error
        : "Simulation request failed.",
    );
  if (
    !data ||
    typeof data.version !== "string" ||
    !data.nodes ||
    !data.weather ||
    ![
      data.missions,
      data.camps,
      data.vehicles,
      data.suppliers,
      data.edges,
      data.events,
      data.incidents,
    ].every(Array.isArray)
  )
    throw Error("Incomplete simulation response. Refresh to retry.");
  return data;
}

const notices = {
  approve: "Dispatch approved",
  reset: "Exercise reset",
  incident: "Incident applied · agents reviewed the plan",
  coordinate: "Coordination complete",
  repair: "Vehicle repaired",
  restock: "Inventory updated",
  cancel: "Reservation released",
};

export function useSimulation() {
  const [s, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const poll = useRef<AbortController | null>(null);
  const writing = useRef(false);

  const read = useCallback(async () => {
    if (writing.current || poll.current) return;
    const request = new AbortController();
    poll.current = request;
    try {
      const next = await snapshot({ signal: request.signal });
      if (!request.signal.aborted) {
        setState((previous) =>
          previous?.version === next.version &&
          !next.missions.some((m) => m.status === "En route")
            ? previous
            : next,
        );
        setError("");
      }
    } catch (e) {
      if (!request.signal.aborted)
        setError(e instanceof Error ? e.message : "Connection lost.");
    } finally {
      if (poll.current === request) poll.current = null;
    }
  }, []);
  useEffect(() => {
    read();
    return () => {
      poll.current?.abort();
      poll.current = null;
    };
  }, [read]);
  const moving = s?.missions.some((m) => m.status === "En route");
  useEffect(() => {
    const id = setInterval(
      () => {
        if (!document.hidden) read();
      },
      moving ? 1200 : 20000,
    );
    const onVisibility = () => {
      if (!document.hidden) read();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [moving, read]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 4200);
    return () => clearTimeout(id);
  }, [notice]);

  const run: Run = async (...[type, data]) => {
    if (!s || writing.current) return false;
    writing.current = true;
    poll.current?.abort();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await snapshot({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, ...data, version: s.version }),
      });
      setState(next);
      setNotice(notices[type]);
      return true;
    } catch (e) {
      // A newer version can refer to a different route or even a reset mission
      // with the same ID. Refresh the view and require a new operator decision.
      try {
        setState(await snapshot());
      } catch {
        /* Preserve the command error. */
      }
      setError(e instanceof Error ? e.message : "Update failed.");
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return { s, busy, error, notice, read, run };
}
