import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { returnHref } from "@/features/sales-returns/return-labels";
import { getSessionGateway } from "@/server/auth/session-gateway.instance";
export const instant = false;
/** The old address of the return editor (`/sales/returns/new?invoice=HD000123`): the return is made at `/sales/invoices/<code>/return` now. */
export default async function Page({ searchParams }: { searchParams: Promise<{ invoice?: string; claim?: string }> }) {
  await connection();
  if (getSessionGateway().mode !== "api") notFound();
  const { invoice, claim } = await searchParams, reference = z.string().trim().min(1).max(60).safeParse(invoice), claimCode = z.string().trim().min(1).max(60).safeParse(claim);
  if (!reference.success) notFound();
  redirect(returnHref(reference.data, claimCode.success ? claimCode.data : undefined));
}
