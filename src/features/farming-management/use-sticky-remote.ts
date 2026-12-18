"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { operationError } from "@/features/operations/ui";
import { useRefreshOnReturn } from "@/shared/hooks/use-refresh-on-return";

/**
 * Like `useRemote`, but a reload keeps the last data on screen instead of clearing it. A list can refresh behind an open
 * in-place editor, and a record can be re-read for conflict review, without unmounting the row or the draft being edited.
 * Coming back to the page reads again in the background (no loading state; a failure keeps what is shown).
 */
export function useStickyRemote<T>(loader: (signal: AbortSignal) => Promise<WorkspaceResult<T>>) {
  const [data, setData] = useState<T>(), [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true), [attempt, setAttempt] = useState(0);
  const background = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      const behind = background.current; background.current = false;
      if (!behind) { setLoading(true); setError(undefined); }
      // A loader that throws must still end the loading state, or the list stays on its skeleton until a reload.
      const result = await Promise.resolve().then(() => loader(controller.signal)).catch((): WorkspaceResult<T> => ({ status: "error", httpStatus: 0, uncertain: false }));
      if (controller.signal.aborted) return;
      setLoading(false);
      if (result.status === "success") { setData(result.data); setError(undefined); } else if (!behind) setError(operationError(result));
    });
    return () => controller.abort();
  }, [loader, attempt]);
  const reload = useCallback(() => setAttempt(value => value + 1), []);
  useRefreshOnReturn(useCallback(() => { background.current = true; setAttempt(value => value + 1); }, []), data !== undefined);
  return { data, error, loading, reload, replace: setData };
}
