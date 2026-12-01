"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AttendanceAction, AttendanceSession, SessionLive } from "@/features/work-day-plans/contracts";
import { planRepository, type Result } from "@/features/work-day-plans/repository";
import { nextPollDelay } from "./session-model";
import { sessionError } from "./session-error";

/** A clock that ticks while mounted, so countdowns redraw without reading the time during render. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(timer); }, [intervalMs]);
  return now;
}

/** Keeps the screen of a tablet on while the code is shown (where the browser allows it; a refusal changes nothing). */
function useScreenAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false;
    const hold = () => { void navigator.wakeLock?.request("screen").then((sentinel) => { if (gone) void sentinel.release(); else lock = sentinel; }).catch(() => undefined); };
    const onVisible = () => { if (document.visibilityState === "visible") hold(); };
    hold();
    document.addEventListener("visibilitychange", onVisible);
    return () => { gone = true; document.removeEventListener("visibilitychange", onVisible); void lock?.release().catch(() => undefined); };
  }, []);
}

/**
 * The open session of a plan while its QR is on the screen: it reads the session (who scanned, who was refused, a fresh code) every few seconds, tells when the connection is lost or the session is gone
 * (closed elsewhere: the API answers 404), and extends or closes it. `first` is what opening answered, shown until the first read.
 */
export function useAttendanceSession(planId: string, action: AttendanceAction, first: SessionLive) {
  const [live, setLive] = useState<SessionLive>(first), [lost, setLost] = useState(false), [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string>(), [reads, setReads] = useState(0);
  const working = useRef(false), mounted = useRef(true), firstCode = useRef(first.code);
  useScreenAwake();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    if (gone) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const result = await planRepository.sessionCurrent(planId, action, controller.signal).catch(() => undefined);
      if (controller.signal.aborted) return;
      if (result?.status === "success") { setLive(result.data); setLost(false); timer = setTimeout(read, nextPollDelay(result.data.code, Date.now())); return; }
      if (result?.httpStatus === 404) { setGone(true); return; }
      setLost(true);
      timer = setTimeout(read, nextPollDelay(undefined, Date.now()));
    };
    timer = setTimeout(read, reads ? 0 : nextPollDelay(firstCode.current, Date.now()));
    return () => { controller.abort(); clearTimeout(timer); };
  }, [planId, action, gone, reads]);

  const run = useCallback(async (work: () => Promise<Result<AttendanceSession>>, done: (session: AttendanceSession) => void) => {
    if (working.current) return false;
    working.current = true; setBusy(true); setError(undefined);
    const result = await work().catch(() => undefined);
    working.current = false;
    if (!mounted.current) return false;
    setBusy(false);
    if (result?.status === "success") { done(result.data); return true; }
    setError(result ? sessionError(result) : "Chưa gửi được. Kiểm tra kết nối rồi thử lại.");
    return false;
  }, []);

  const sessionId = live.session.id;
  /** Lengthens the session; the next read follows at once so the code and the lists are current. */
  const extend = () => run(() => planRepository.extendSession(planId, sessionId), (session) => { setLive((current) => ({ ...current, session })); setReads((count) => count + 1); });
  /** Closes the session now: the codes stop working. */
  const close = () => run(() => planRepository.closeSession(planId, sessionId), (session) => setLive((current) => ({ ...current, session, code: null })));
  return { live, lost, gone, busy, error, setError, extend, close };
}
