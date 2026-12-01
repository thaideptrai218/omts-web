"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Failure, Result } from "@/features/input-items/repository";
import { sheetError } from "./repository";

/** One write at a time: `run` answers the data of a success, or undefined with `error` set in the words of the screen (the form stays open for the user to fix). */
export function useSheetCall() {
  const [pending, setPending] = useState(false), [error, setError] = useState<string>(), [failure, setFailure] = useState<Failure>();
  const active = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback(async <T,>(call: () => Promise<Result<T>>): Promise<T | undefined> => {
    if (active.current) return undefined;
    active.current = true; setPending(true); setError(undefined); setFailure(undefined);
    const result = await call().catch(() => undefined);
    active.current = false;
    if (!mounted.current) return undefined;
    setPending(false);
    if (result?.status === "success") return result.data;
    setError(result ? sheetError(result) : "Chưa gửi được. Kiểm tra kết nối rồi thử lại.");
    setFailure(result);
    return undefined;
  }, []);
  /** `failure` is the refused call itself (a plan that must be locked first is named in it); `clear` drops the message and the failure together. */
  return { pending, error, failure, run, setError, clear: () => { setError(undefined); setFailure(undefined); } };
}
