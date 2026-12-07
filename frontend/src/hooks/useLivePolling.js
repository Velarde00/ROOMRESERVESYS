import { useEffect, useRef } from "react";

export default function useLivePolling({ poll, paused = false, intervalMs = 30000 }) {
  const pollRef = useRef(poll);
  const pausedRef = useRef(paused);
  const runningRef = useRef(false);

  useEffect(() => {
    pollRef.current = poll;
  }, [poll]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (
        cancelled ||
        pausedRef.current ||
        document.visibilityState !== "visible" ||
        runningRef.current
      ) {
        return;
      }

      runningRef.current = true;
      try {
        await pollRef.current();
      } catch {
        // The page keeps ownership of its visible error state.
      } finally {
        runningRef.current = false;
      }
    };

    const intervalId = window.setInterval(run, intervalMs);
    document.addEventListener("visibilitychange", run);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", run);
    };
  }, [intervalMs]);
}
