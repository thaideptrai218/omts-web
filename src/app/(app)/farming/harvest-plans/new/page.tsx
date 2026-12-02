import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSessionGateway } from "@/server/auth/session-gateway.instance";
import { PlanEditorPage } from "@/features/harvest-plans/plan-editor";
export const instant = false;
/** `?order=<id>` starts the plan for that order (a plan serves one order); `?copy=<id>` starts from another plan; `?date=yyyy-MM-dd` starts it on that day; `?raft=<id>` starts it with that raft as the first line. */
export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string | string[]; copy?: string; date?: string; raft?: string }> }) {
  await connection();
  if (getSessionGateway().mode !== "api") notFound();
  const { order, copy, date, raft } = await searchParams;
  const plannedOn = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const orderIds = (Array.isArray(order) ? order : order ? [order] : []).slice(0, 1);
  const raftId = raft && /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(raft) ? raft : undefined;
  return <PlanEditorPage key={`${copy ?? ""}|${orderIds.join(",")}|${plannedOn ?? ""}|${raftId ?? ""}`} copyFrom={copy} orderIds={orderIds} plannedOn={plannedOn} startRaftId={raftId} />;
}
