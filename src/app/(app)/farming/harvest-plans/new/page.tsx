import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSessionGateway } from "@/server/auth/session-gateway.instance";
import { PlanEditorPage } from "@/features/harvest-plans/plan-editor";
export const instant = false;
/** `?order=<id>` (repeatable) starts the plan for those orders; `?copy=<id>` starts from another plan; `?date=yyyy-MM-dd` starts it on that day. */
export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string | string[]; copy?: string; date?: string }> }) {
  await connection();
  if (getSessionGateway().mode !== "api") notFound();
  const { order, copy, date } = await searchParams;
  const plannedOn = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const orderIds = (Array.isArray(order) ? order : order ? [order] : []).slice(0, 20);
  return <PlanEditorPage key={`${copy ?? ""}|${orderIds.join(",")}|${plannedOn ?? ""}`} copyFrom={copy} orderIds={orderIds} plannedOn={plannedOn} />;
}
