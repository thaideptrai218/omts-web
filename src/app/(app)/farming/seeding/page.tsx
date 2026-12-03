import { notFound } from "next/navigation";
import { connection } from "next/server";
import { OperationScreen } from "@/features/operations/operation-screen";
import { getSessionGateway } from "@/server/auth/session-gateway.instance";

export const metadata = { title: "Thả giống" };
export const instant = false;
/** The seeding records, one row per raft of the chosen zone: the same records as the raft's own tab, reached from the menu. */
export default async function SeedingPage() {
  await connection();
  if (getSessionGateway().mode !== "api") notFound();
  return <OperationScreen area="seeding" />;
}
