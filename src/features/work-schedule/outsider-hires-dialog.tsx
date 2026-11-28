"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/management-page";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { ErrorNotice, Skeleton } from "@/features/operations/ui";
import { fmt, viDate } from "@/features/purchase-documents/document-parts";
import type { OutsiderHire } from "@/features/work-day-plans/contracts";
import { OutsiderPayDialog } from "@/features/work-day-plans/outsider-dialogs";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { kindLabel } from "@/features/work-day-plans/plan-model";
import s from "@/features/work-day-plans/work-day-plans.module.css";

type Remote = { data?: readonly OutsiderHire[]; error?: string; loading: boolean; reload(): void; refresh(): void };

/**
 * "Thuê ngoài chưa trả": the outsider lines of the plans that are not paid yet, for the Accountant and the Owner. Each line names its plan (which opens in its own dialog), the day, the raft or zone,
 * the people at their rate, the amount and who is paid; "Thanh toán" opens the same voucher form as the wages. `onPaid` runs after a payment, so the count behind the button refreshes.
 */
export function OutsiderHiresDialog({ hires, canPay, onClose, onPaid }: { hires: Remote; canPay: boolean; onClose(): void; onPaid(): void }) {
  const [paying, setPaying] = useState<OutsiderHire>(), [openPlanId, setOpenPlanId] = useState<string>();
  const lines = hires.data ?? [], total = lines.reduce((sum, line) => sum + line.amount, 0);

  return <Dialog open size="xl" title="Thuê ngoài chưa trả" onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={`${managementStyles.theme} ${s.dialog}`}>
      <p className={s.muted}>Nhân công thuê ngoài của các kế hoạch ngày làm chưa hủy mà chưa có phiếu chi. Thanh toán xong, phiếu chi nằm trong Sổ quỹ.</p>
      <ErrorNotice error={hires.error} />
      {hires.loading ? <Skeleton /> : hires.error ? <Button className="w-auto" variant="secondary" onClick={hires.reload}>Tải lại danh sách</Button> : <>
        <div className={s.subTable}><table className={s.table}>
          <thead><tr><th>Kế hoạch</th><th>Ngày</th><th>Bè / Vùng</th><th className={s.right}>Số người × đơn giá</th><th className={s.right}>Thành tiền</th><th>Người nhận</th><th aria-label="Thao tác" /></tr></thead>
          <tbody>
            {lines.map((line) => <tr key={line.id}>
              <td><button type="button" className={s.link} onClick={() => setOpenPlanId(line.planId)}>{line.planCode}</button><small className={s.sub}>{kindLabel[line.kind]}</small></td>
              <td>{viDate(line.workDate)}</td>
              <td>{line.raft ? line.raft.code : `Vùng ${line.zone.code}`}</td>
              <td className={s.right}>{line.people} × {fmt(line.ratePerSession)}</td>
              <td className={s.right}>{fmt(line.amount)}</td>
              <td>{line.payeeName || "—"}{line.planStatus === "Completed" && <small className={s.sub}><StatusPill tone="neutral">Đã hoàn thành</StatusPill></small>}</td>
              <td className={s.actions}>{canPay && <Button className="w-auto" onClick={() => setPaying(line)}>Thanh toán</Button>}</td>
            </tr>)}
            {!lines.length && <tr><td colSpan={7} className={s.emptyCell}>Không còn nhân công thuê ngoài nào chưa trả.</td></tr>}
          </tbody>
        </table></div>
        {lines.length > 0 && <p className={s.muted}>{lines.length} dòng · còn phải trả {fmt(total)} đ</p>}
      </>}
      <div className="flex justify-end"><Button className="w-auto" variant="secondary" onClick={onClose}>Đóng</Button></div>
    </div>
    {paying && <OutsiderPayDialog plan={{ id: paying.planId, code: paying.planCode }} outsider={paying} onClose={() => setPaying(undefined)}
      onPaid={() => { setPaying(undefined); hires.refresh(); onPaid(); }} />}
    {openPlanId && <WorkDayPlanDialog planId={openPlanId} onClose={() => { setOpenPlanId(undefined); hires.refresh(); onPaid(); }} />}
  </Dialog>;
}
