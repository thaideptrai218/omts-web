import { afterEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ addCage: vi.fn(), updateCage: vi.fn() }));
vi.mock("./repository", () => ({ lotRepository: repo }));
import { clearCageQueues, queueCage, queueIdOf, queueWrite, queuedCages, retryCage, type SheetRef } from "./cage-write-queue";

const lotId = "122bb318-a72e-49aa-a8d7-a6169f889007", zoneId = "z";
const sheetA: SheetRef = { lotId, sheetId: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0a01", zoneId }, sheetB: SheetRef = { lotId, sheetId: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b02", zoneId };
const view = (ref: SheetRef, numbers: number[]) => ({ sheetId: ref.sheetId, sheetCode: "TH-P", cages: numbers.map((number) => ({ id: `c${number}`, number, kg: 10, productId: null, weighedAt: null })) });
const ok = (data: unknown) => ({ status: "success", data });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => { clearCageQueues(); vi.clearAllMocks(); });

describe("the write queue of a sheet", () => {
  it("keys the queue by lot and sheet", () => {
    expect(queueIdOf(sheetA)).toBe(`${lotId}:${sheetA.sheetId}`);
    expect(queueIdOf(sheetA)).not.toBe(queueIdOf(sheetB));
  });
  it("sends each cage to its own sheet with the number typed for that sheet, so two sheets both start at 1", async () => {
    repo.addCage.mockImplementation((_lot: string, _zone: string, body: { sheetId: string; number: number }) => Promise.resolve(ok(view(body.sheetId === sheetA.sheetId ? sheetA : sheetB, [body.number]))));
    queueCage(sheetA, { number: 1, kg: 10 });
    queueCage(sheetB, { number: 1, kg: 20 });
    await vi.waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
    expect(repo.addCage.mock.calls.map((call) => [call[2].sheetId, call[2].number, call[2].kg])).toEqual([[sheetA.sheetId, 1, 10], [sheetB.sheetId, 1, 20]]);
    await settle();
    expect(queuedCages(queueIdOf(sheetA))).toHaveLength(0);
    expect(queuedCages(queueIdOf(sheetB))).toHaveLength(0);
  });
  it("saves the cages of one sheet one after the other, in the order typed, but never makes a sheet wait for another", async () => {
    const release: Record<string, () => void> = {};
    repo.addCage.mockImplementation((_lot: string, _zone: string, body: { sheetId: string; number: number }) => new Promise((resolve) => { release[`${body.sheetId}:${body.number}`] = () => resolve(ok(view(sheetA, [body.number]))); }));
    queueCage(sheetA, { number: 1, kg: 10 });
    queueCage(sheetA, { number: 2, kg: 11 });
    queueCage(sheetB, { number: 1, kg: 20 });
    // A's second cage waits for A's first; B's first goes at once.
    await vi.waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
    expect(repo.addCage.mock.calls.map((call) => [call[2].sheetId === sheetA.sheetId ? "A" : "B", call[2].number])).toEqual([["A", 1], ["B", 1]]);
    release[`${sheetA.sheetId}:1`]();
    await vi.waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(3));
    expect(repo.addCage.mock.calls[2][2]).toMatchObject({ sheetId: sheetA.sheetId, number: 2 });
  });
  it("sends the cage again for the lowest free number, same operation id, when the sheet says the number is taken", async () => {
    repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 400, code: "MSG-GEN-01", problem: { field: "Number" }, uncertain: false }).mockResolvedValue(ok(view(sheetA, [2])));
    queueCage(sheetA, { number: 1, kg: 7 });
    await vi.waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
    const [first, second] = repo.addCage.mock.calls.map((call) => call[2]);
    expect(first.number).toBe(1);
    expect(second).not.toHaveProperty("number");
    expect(second.clientOperationId).toBe(first.clientOperationId);
  });
  it("keeps a failed cage on its own sheet's queue and sends it again with the same operation id", async () => {
    repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 0, uncertain: true }).mockResolvedValue(ok(view(sheetA, [1])));
    queueCage(sheetA, { number: 1, kg: 9 });
    await vi.waitFor(() => expect(queuedCages(queueIdOf(sheetA))[0]?.status).toBe("failed"));
    expect(queuedCages(queueIdOf(sheetB))).toHaveLength(0);
    const key = queuedCages(queueIdOf(sheetA))[0].key;
    retryCage(queueIdOf(sheetA), key);
    await vi.waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
    expect(repo.addCage.mock.calls[0][2].clientOperationId).toBe(repo.addCage.mock.calls[1][2].clientOperationId);
  });
  it("runs a correction after the cages typed before it on the same sheet", async () => {
    let release: () => void = () => {};
    repo.addCage.mockImplementation(() => new Promise((resolve) => { release = () => resolve(ok(view(sheetA, [1]))); }));
    repo.updateCage.mockResolvedValue(ok(view(sheetA, [1])));
    queueCage(sheetA, { number: 1, kg: 5 });
    const done = queueWrite(queueIdOf(sheetA), () => repo.updateCage(lotId, zoneId, { sheetId: sheetA.sheetId, cageId: "c1", kg: 6 }));
    await vi.waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
    await settle();
    expect(repo.updateCage).not.toHaveBeenCalled();
    release();
    await done;
    expect(repo.updateCage).toHaveBeenCalledTimes(1);
  });
});
