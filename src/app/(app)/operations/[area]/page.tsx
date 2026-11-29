import { notFound } from "next/navigation";
import { connection } from "next/server";
import { operationAreas, type OperationArea } from "@/features/operations/permissions";
import { OperationScreen } from "@/features/operations/operation-screen";
import { getSessionGateway } from "@/server/auth/session-gateway.instance";
import { DemoWorkforceScreen } from "@/features/workforce-demo/screen";
import { DemoPaymentScreen, DemoReceiptScreen } from "@/features/accounting-demo/screen";
const retiredAreas: ReadonlySet<string> = new Set(["seeding", "harvest"]);
// The client-restored demo session intentionally withholds this segment.
export const instant = false;
export default async function OperationsPage({ params }: { params: Promise<{ area: string }> }) {
  await connection();
  const { area } = await params;
  // Thả giống and Thu hoạch live in the "Thả giống & Thu hoạch" tab of the raft; their BFF doors stay.
  if (!operationAreas.includes(area as OperationArea) || retiredAreas.has(area)) notFound();
  if (getSessionGateway().mode !== "api") {
    if (area === "workforce") return <DemoWorkforceScreen />;
    if (area === "purchase-receipts") return <DemoReceiptScreen />;
    if (area === "supplier-payments") return <DemoPaymentScreen />;
    notFound();
  }
  return <OperationScreen key={area} area={area as OperationArea} />;
}
