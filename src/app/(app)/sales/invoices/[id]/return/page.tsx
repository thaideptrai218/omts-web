import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { ReturnEditorPage } from "@/features/sales-returns/return-editor";
import { getSessionGateway } from "@/server/auth/session-gateway.instance";
export const instant = false;
/** The return of one invoice, named by its code (`/sales/invoices/HD000123/return`; an id is read too). `?claim=KN000012` is the claim the return carries out. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ claim?: string }> }) {
  await connection();
  if (getSessionGateway().mode !== "api") notFound();
  const { id } = await params, { claim } = await searchParams;
  const invoice = z.string().trim().min(1).max(60).safeParse(decodeURIComponent(id)), claimCode = z.string().trim().min(1).max(60).safeParse(claim);
  if (!invoice.success) notFound();
  return <ReturnEditorPage key={`${invoice.data}:${claimCode.success ? claimCode.data : ""}`} invoice={invoice.data} claim={claimCode.success ? claimCode.data : undefined} />;
}
