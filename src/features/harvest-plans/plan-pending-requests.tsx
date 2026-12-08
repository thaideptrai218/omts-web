import Link from "next/link";
import { requestsHref } from "@/features/purchase-requests/request-links";
import { ORDER } from "@/features/sales-orders/contracts";
import type { OrderView } from "@/features/sales-orders/contracts";
import { REQUEST_STATUS_IDS as REQUEST } from "@/features/trader-purchases/contracts";
import type { PlanView } from "./contracts";
import styles from "./plans.module.css";

/** A purchase request that still waits, which holds "Chốt kế hoạch" back (409 REQUEST_NOT_ACCEPTED): what the link opens and what it reads. */
export type PendingRequest = { reference: string; label: string };

/** Of a saved plan: the API names the waiting request of each of its orders. */
export const pendingOfPlan = (orders: PlanView["orders"]): PendingRequest[] => orders.flatMap((order) => order.unacceptedRequestCode
  ? [{ reference: order.unacceptedRequestCode, label: `${order.unacceptedRequestCode} (đơn ${order.code})` }] : []);

const WAITING: ReadonlySet<number> = new Set([REQUEST.awaiting, REQUEST.awaitingStaff, REQUEST.awaitingTrader]);
/** Of the orders picked in the form, which may not be saved yet. */
export const pendingOfOrders = (orders: Iterable<OrderView>): PendingRequest[] => [...orders].flatMap((order) =>
  order.statusId !== ORDER.cancelled && order.purchaseRequest && WAITING.has(order.purchaseRequest.statusId) ? [{ reference: order.purchaseRequest.id, label: `của đơn ${order.code}` }] : []);

/**
 * Why the plan cannot be confirmed yet, with a link to each request to accept. `draftFirst` is the form: leaving it would lose what is not saved, and a request is only accepted against a saved plan,
 * so it names the requests without a link and asks for "Lưu nháp" first.
 */
export function PendingRequestsNotice({ requests, draftFirst = false }: { requests: readonly PendingRequest[]; draftFirst?: boolean }) {
  if (!requests.length) return null;
  return <p className={styles.warnText} role="status" data-testid="plan-pending-requests">
    Chưa chốt được kế hoạch vì yêu cầu mua chưa được nhận đơn: {requests.map((request, index) => <span key={request.reference}>{index > 0 && ", "}{draftFirst ? request.label : <Link className="underline" href={requestsHref(request.reference)}>{request.label}</Link>}</span>)}.
    {" "}{draftFirst ? "Bấm Lưu nháp trước. Khi" : "Khi"} mọi bè đã đủ người (hoặc đã chốt lịch), mở yêu cầu và bấm Nhận đơn rồi chốt kế hoạch.
  </p>;
}
