"use client";
import { useSyncExternalStore } from "react";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { operationError } from "@/features/operations/ui";
import type { CageSheet } from "./cage-contracts";
import { cageErrorText } from "./cage-weighing-math";
import { lotRepository } from "./repository";

/**
 * Every write of a weighing sheet (add, correct, remove, complete) goes through one queue per sheet, so the answers (each the whole sheet) arrive in the order the writes were sent and a correction never races an add.
 * Two sheets never wait for each other. The queue lives at module level, keyed by lot and sheet: closing the tab or the dialog does not lose a cage that is still waiting or has failed, and reopening the sheet shows it again. A cage the user typed
 * is never dropped silently: a failed one stays (with its error) until it is sent again or, when the failure was certain, discarded by the user. Each queued cage has its own `clientOperationId`, kept on every retry,
 * so the API weighs it once. A queue that has nothing left to show is deleted from the registry, and every queue is cleared on sign-out.
 */
/** The sheet a queue belongs to; `zoneId` is the zone of the lot, for the right of the caller. */
export type SheetRef = { lotId: string; sheetId: string; zoneId: string };
/** The key of a sheet's queue. */
export const queueIdOf = (ref: Pick<SheetRef, "lotId" | "sheetId">) => `${ref.lotId}:${ref.sheetId}`;
export type QueuedCage = {
  key: string; lotId: string; sheetId: string; zoneId: string; operationId: string;
  /** The number (Lồng N of the sheet) the cage was typed for; absent after the API refused the number and the cage was sent again for the lowest free one. */
  number?: number; kg: number; productId?: string;
  status: "waiting" | "saving" | "failed";
  /** The number the cage was typed for, kept after `number` is dropped, to tell the user where it went. */
  requested: number;
  /** The cage numbers of the sheet when it was typed, used to find the number it landed in when no newer sheet is known. */
  baseline?: readonly number[];
  error?: string;
  /** The last failure may have been saved anyway (the answer was lost): the cage can only be sent again (the same operation id makes that safe), never discarded and typed afresh. */
  uncertain?: boolean;
};
/** A sheet a write got back, with the order in which the writes were answered; a read started before it is older. */
export type WrittenSheet = { sheet: CageSheet; seq: number };

type SheetQueue = { entries: readonly QueuedCage[]; chain: Promise<void>; jobs: number; sheet?: WrittenSheet; notices: readonly string[]; watched: boolean };
const queues = new Map<string, SheetQueue>();
const listeners = new Set<() => void>();
const NONE: readonly QueuedCage[] = [];
const NO_NOTICES: readonly string[] = [];
let sequence = 0;
/** The order number of the last answered write: a read that starts now is newer than every sheet written up to it. */
export const writeSequence = () => sequence;

function prune(queueId: string) {
  const queue = queues.get(queueId);
  if (queue && !queue.watched && !queue.entries.length && !queue.jobs && !queue.notices.length) queues.delete(queueId);
}
const emit = () => { for (const listener of listeners) listener(); syncLeaveWarning(); };
const queueOf = (queueId: string): SheetQueue => { let queue = queues.get(queueId); if (!queue) { queue = { entries: NONE, chain: Promise.resolve(), jobs: 0, notices: NO_NOTICES, watched: false }; queues.set(queueId, queue); } return queue; };
const setEntries = (queueId: string, entries: readonly QueuedCage[]) => { queueOf(queueId).entries = entries.length ? entries : NONE; prune(queueId); emit(); };
const patchEntry = (queueId: string, key: string, change: Partial<QueuedCage>) => setEntries(queueId, queueOf(queueId).entries.map((entry) => entry.key === key ? { ...entry, ...change } : entry));
const dropEntry = (queueId: string, key: string) => setEntries(queueId, queueOf(queueId).entries.filter((entry) => entry.key !== key));

/** The cages of the sheet still waiting to be saved or failed, oldest first. */
export const queuedCages = (queueId: string): readonly QueuedCage[] => queues.get(queueId)?.entries ?? NONE;
/** The newest sheet a queued write got back, with its order among the writes. */
export const latestWritten = (queueId: string): WrittenSheet | undefined => queues.get(queueId)?.sheet;
/** The screen shows the sheet: its kept answer is dropped (the screen reads a fresh one) unless writes are still going. Call `releaseSheet` when it stops showing it. */
export function watchSheet(queueId: string) {
  const queue = queueOf(queueId);
  queue.watched = true;
  if (!queue.entries.length && !queue.jobs) { queue.sheet = undefined; emit(); }
}
export function releaseSheet(queueId: string) {
  const queue = queues.get(queueId);
  if (!queue) return;
  queue.watched = false;
  if (!queue.entries.length && !queue.jobs) queue.sheet = undefined;
  prune(queueId);
}
/** Notices for the user ("Lồng 3 đã có người cân, đã lưu vào lồng 5"). */
export const dismissCageNotices = (queueId: string) => { const queue = queues.get(queueId); if (queue) { queue.notices = NO_NOTICES; prune(queueId); emit(); } };

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useQueuedCages = (queueId: string) => useSyncExternalStore(subscribe, () => queuedCages(queueId), () => NONE);
export const useLatestSheet = (queueId: string) => useSyncExternalStore(subscribe, () => queues.get(queueId)?.sheet, () => undefined);
export const useCageNotices = (queueId: string) => useSyncExternalStore(subscribe, () => queues.get(queueId)?.notices ?? NO_NOTICES, () => NO_NOTICES);
/** True while any write of the sheet (add, correct, remove, complete) is waiting or running. */
export const useQueueBusy = (queueId: string) => useSyncExternalStore(subscribe, () => (queues.get(queueId)?.jobs ?? 0) > 0, () => false);

// Leaving the page with cages not saved yet loses them: ask first, as long as any sheet has one.
function leaveWarning(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
let warning = false;
function syncLeaveWarning() {
  if (typeof window === "undefined") return;
  const pending = [...queues.values()].some((queue) => queue.entries.length > 0 || queue.jobs > 0);
  if (pending && !warning) { window.addEventListener("beforeunload", leaveWarning); warning = true; }
  if (!pending && warning) { window.removeEventListener("beforeunload", leaveWarning); warning = false; }
}

type Failed = Exclude<WorkspaceResult<unknown>, { status: "success" }>;
const isUncertain = (result: Failed) => result.uncertain || result.httpStatus === 0;
function failure(result: Failed) {
  return cageErrorText(result, "cage") ?? (result.httpStatus === 0 ? "Chưa gửi được, mạng đang chập chờn. Số vừa nhập vẫn còn, bấm Gửi lại." : operationError(result));
}
async function guarded<T>(call: () => Promise<WorkspaceResult<T>>): Promise<WorkspaceResult<T>> {
  try { return await call(); } catch { return { status: "error", httpStatus: 0, uncertain: true }; }
}
/** The sheet a write got back, kept so the screen shows it before the next read. */
export function applySheet(queueId: string, sheet: CageSheet) { const queue = queues.get(queueId); if (queue) { sequence += 1; queue.sheet = { sheet, seq: sequence }; emit(); } }
function notify(queueId: string, text: string) { const queue = queues.get(queueId); if (queue) { queue.notices = [...queue.notices, text]; emit(); } }
function enqueue(queueId: string, job: () => Promise<void>) {
  const queue = queueOf(queueId);
  queue.jobs += 1; emit();
  const run = async () => { try { await job(); } finally { const current = queues.get(queueId); if (current) { current.jobs -= 1; prune(queueId); emit(); } } };
  queue.chain = queue.chain.then(run, run);
  return queue.chain;
}

async function save(queueId: string, key: string) {
  let entry = queuedCages(queueId).find((item) => item.key === key);
  if (!entry || entry.status === "saving") return;
  patchEntry(queueId, key, { status: "saving", error: undefined });
  for (;;) {
    entry = queuedCages(queueId).find((item) => item.key === key);
    if (!entry) return;
    const body = { kg: entry.kg, clientOperationId: entry.operationId, ...(entry.productId ? { productId: entry.productId } : {}), ...(entry.number != null ? { number: entry.number } : {}) };
    const kept = queues.get(queueId)?.sheet?.sheet, known = new Set(kept ? kept.cages.map((cage) => cage.number) : entry.baseline ?? []);
    const result = await guarded(() => lotRepository.addCage(entry!.lotId, entry!.zoneId, { sheetId: entry!.sheetId, ...body }));
    if (result.status === "success") {
      // A cage sent again without its number lands in the lowest free one: tell the user where it went.
      if (entry.number == null) {
        const landed = result.data.cages.map((cage) => cage.number).filter((number) => !known.has(number));
        if (landed.length === 1 && landed[0] !== entry.requested) notify(queueId, `Lồng ${entry.requested} đã có người cân, đã lưu vào lồng ${landed[0]}.`);
      }
      applySheet(queueId, result.data); dropEntry(queueId, key); return;
    }
    // The number was taken meanwhile: send the same cage again, same operation id, and let the API pick the lowest free number.
    if (result.httpStatus === 400 && result.problem?.field?.toLowerCase() === "number" && entry.number != null) { patchEntry(queueId, key, { number: undefined }); continue; }
    patchEntry(queueId, key, { status: "failed", error: failure(result), uncertain: isUncertain(result) });
    return;
  }
}

/** Queue a cage typed for a number of the sheet: it shows at once as "đang lưu…" and is saved after the writes before it. `baseline`: the cage numbers of the sheet on screen. */
export function queueCage(ref: SheetRef, cage: { number: number; kg: number; productId?: string; baseline?: readonly number[] }): string {
  const key = crypto.randomUUID(), queueId = queueIdOf(ref);
  setEntries(queueId, [...queuedCages(queueId), { key, lotId: ref.lotId, sheetId: ref.sheetId, zoneId: ref.zoneId, operationId: crypto.randomUUID(), status: "waiting", requested: cage.number, ...cage }]);
  void enqueue(queueId, () => save(queueId, key));
  return key;
}
/** Send a failed cage again with the same operation id (safe even when the first send was saved). */
export function retryCage(queueId: string, key: string) {
  const entry = queuedCages(queueId).find((item) => item.key === key);
  if (!entry || entry.status !== "failed") return;
  patchEntry(queueId, key, { status: "waiting", error: undefined });
  void enqueue(queueId, () => save(queueId, key));
}
/** The user gives a failed cage up. Only a certain failure may be given up; an uncertain one may have been saved. */
export function discardCage(queueId: string, key: string) {
  const entry = queuedCages(queueId).find((item) => item.key === key);
  if (entry && !entry.uncertain) dropEntry(queueId, key);
}

/** Run any call of the sheet in the same line as the cage writes; resolves with its answer. `onSuccess` runs inside the same turn of the line, before the next write starts. */
export function runInQueue<T>(queueId: string, call: () => Promise<WorkspaceResult<T>>, onSuccess?: (data: T) => void): Promise<WorkspaceResult<T>> {
  return new Promise((resolve) => {
    void enqueue(queueId, async () => {
      const result = await guarded(call);
      if (result.status === "success") onSuccess?.(result.data);
      resolve(result);
    });
  });
}

/** What a queued correction or removal came to: a refusal in words, or `gone` when the API no longer knows the cage (404), so the sheet on screen is out of date and must be read again. */
export type WriteOutcome = { refusal?: string; gone?: boolean };
/** A correction or a removal, in the same line as the adds. A removal sent again for a cage that is already gone counts as done. */
export async function queueWrite(queueId: string, call: () => Promise<WorkspaceResult<CageSheet>>): Promise<WriteOutcome> {
  const result = await runInQueue(queueId, call, (sheet) => applySheet(queueId, sheet));
  if (result.status === "success") return {};
  return { refusal: failure(result), ...(result.httpStatus === 404 ? { gone: true } : {}) };
}

const opened = new Map<string, string>();
/** The sheet each lot was last weighed on: after a save the row is read again and its tab opens on the same sheet. */
export const rememberSheet = (lotId: string, sheetId: string) => { opened.set(lotId, sheetId); };
export const rememberedSheet = (lotId: string) => opened.get(lotId);

/** Forget every queue and the sheets remembered: on sign-out, and between tests. */
export function clearCageQueues() { queues.clear(); opened.clear(); emit(); }
