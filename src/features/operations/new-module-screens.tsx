"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { requestsHref } from "@/features/purchase-requests/request-links";
import { TraderPurchasesScreen } from "@/features/trader-purchases/trader-purchases-screen";
import { TraderRequestDetailPage } from "@/features/trader-purchases/trader-request-detail-page";
import { Skeleton } from "./ui";

/**
 * A trader keeps the screen "Đơn mua của tôi" (GET /api/me/purchases, in kg). For the cooperative the requests are answered in the dialog of the Đặt hàng screen, so the old
 * addresses (the list, the list with `?code=`, one request by id) lead there and open the dialog.
 */
export function PurchaseRequestsScreen() {
  const { identity } = useApiWorkspace();
  return identity.subjectType === "Trader" ? <TraderPurchasesScreen /> : <ToRequestsDialog />;
}

export function PurchaseRequestDetailPage({ id }: { id: string }) {
  const { identity } = useApiWorkspace();
  return identity.subjectType === "Trader" ? <TraderRequestDetailPage id={id} /> : <ToRequestsDialog reference={id} />;
}

function ToRequestsDialog({ reference }: { reference?: string }) {
  const router = useRouter();
  useEffect(() => { router.replace(requestsHref(reference ?? new URLSearchParams(window.location.search).get("code") ?? undefined)); }, [router, reference]);
  return <Skeleton />;
}

export { WorkforceScreen } from "./workforce-screen";
