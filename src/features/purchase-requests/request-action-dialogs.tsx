"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { z } from "zod";
import { MoneyField, UnitField } from "@/components/form/number-fields";
import { Button, buttonClassName } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { newPlanHref, planHref } from "@/features/harvest-plans/plan-labels";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast-provider";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import * as c from "@/features/operations/new-module-contracts";
import { ErrorNotice, Field, Note, Select, businessToday, money, useMutation, useRemote } from "@/features/operations/ui";
import { product as productSchema } from "@/features/sales-api/contracts";
import { OrderCustomerPicker, type OrderCustomer } from "@/features/sales-orders/order-customer-picker";
import { orderHref, processOrderHref } from "@/features/sales-orders/order-labels";
import { formatDate } from "@/features/trader-purchases/presentation";
import { productRepository } from "@/features/trader-purchases/purchase-repository";
import { useKgPerCage } from "@/features/harvest-settings-lookup/use-kg-per-cage";
import { estimateOf, termsOf, type ChosenLots, type PlanState } from "./request-flow";
import { requestRepository } from "./request-repository";
import s from "./purchase-requests.module.css";

const NOTE_MAX = 1000;
const code = (request: c.PurchaseRequest) => request.code || "yêu cầu mua";
const wholeNumber = (text: string) => /^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : undefined;
const kgText = (kg: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(kg)} kg`;
/** The kg and amount of a form, as one live line ("~250 kg · thành tiền ~12.500.000 đ"); empty until the cages are valid. */
function previewText(cages: number | undefined, price: number | undefined, kgPerCage: number | null) {
  const estimate = cages ? estimateOf(cages, price ?? null, kgPerCage) : null;
  return estimate ? `Khoảng ${kgText(estimate.kg)}${estimate.amount !== null ? ` · thành tiền khoảng ${money(estimate.amount)}` : ""} (ước tính, kg thực tế cân tại cảng)` : undefined;
}
const dialogShell = (pending: boolean, onClose: () => void) => ({ open: true as const, mobileLayout: "compact" as const, dismissible: !pending, onOpenChange: (open: boolean) => { if (!open) onClose(); } });

/** Where an accepted request goes next: the harvest plan it already has (harvest, then weigh), or a new plan for its order when it has none; otherwise just its order. */
function acceptedNext(plan: PlanState | undefined, orderId: string | null | undefined, planAccess: { view: boolean; create: boolean }, lots?: ChosenLots) {
  if (lots && orderId) return { href: processOrderHref(orderId) ?? "", label: "Tạo hóa đơn", note: "Bước tiếp theo: lập hóa đơn từ lô đã chọn. Lô chưa được giữ riêng cho đơn này." };
  if (typeof plan === "object" && plan.source === "harvest-plan" && planAccess.view) return { href: planHref(plan.code), label: `Mở kế hoạch thu hoạch ${plan.code}`, note: `Bước tiếp theo: thu hoạch theo kế hoạch ${plan.code}, rồi cân hàng vào phiếu cân của đơn.` };
  if (plan === "none" && orderId && planAccess.create) return { href: newPlanHref([orderId]), label: "Lập kế hoạch thu hoạch", note: "Bước tiếp theo: lập kế hoạch thu hoạch cho đơn này." };
  return undefined;
}

/** "Nhận đơn": the cages accepted (at most those agreed), the delivery day, whether the customer may pay later; afterwards the link to the order and the next step of the harvest. */
export function AcceptDialog({ request, plan, lots, planAccess = { view: false, create: false }, onClose, onChanged }: { request: c.PurchaseRequest; /** The harvest plan of the request, as its detail shows it. */ plan?: PlanState; /** The lots with kg left it is sold from, when no harvest is planned. */ lots?: ChosenLots; planAccess?: { view: boolean; create: boolean }; onClose(): void; onChanged(): void }) {
  const terms = termsOf(request), today = businessToday(), earliest = request.workPlan && request.workPlan.workDate > today ? request.workPlan.workDate : today;
  const max = request.agreedCages || request.requestedCages;
  const [values, setValues] = useState({ cages: String(terms.cages), pickupDate: terms.pickupDate < earliest ? earliest : terms.pickupDate, payLater: false, note: "" });
  const [formError, setFormError] = useState<string>(), [accepted, setAccepted] = useState<c.PurchaseRequest>();
  const mutation = useMutation(), { notify } = useToast();

  async function submit() {
    const cages = wholeNumber(values.cages);
    if (!cages || cages > max) { setFormError(`Số lồng nhận phải từ 1 đến ${max} lồng.`); return; }
    const needed = lots ? estimateOf(cages, null, terms.kgPerCage)?.kg : undefined;
    if (lots && needed !== undefined && needed > lots.kg) { setFormError(`Các lô đã chọn còn ${kgText(lots.kg)}, chưa đủ ${kgText(needed)} cho ${cages} lồng.`); return; }
    if (!values.pickupDate || values.pickupDate < earliest) { setFormError(`Ngày giao phải từ ${formatDate(earliest)} trở đi${earliest > today ? " (ngày làm của kế hoạch)" : ""}.`); return; }
    const payload = c.acceptRequestSchema.safeParse({ acceptedCages: cages, pickupDate: values.pickupDate, payLaterAgreed: values.payLater, note: values.note.trim() || null, rowVersion: request.rowVersion, ...(lots ? { harvestLotIds: lots.ids } : {}) });
    if (!payload.success) { setFormError(`Ghi chú tối đa ${NOTE_MAX} ký tự.`); return; }
    setFormError(undefined);
    const saved = await mutation.run(() => requestRepository.accept(request.id, payload.data));
    if (!saved) return;
    notify({ tone: "success", title: `Đã nhận yêu cầu mua ${code(request)}.` });
    setAccepted(saved); onChanged();
  }

  if (accepted) {
    const orderCode = accepted.salesOrderCode ?? request.salesOrderCode, next = acceptedNext(plan, accepted.salesOrderId ?? request.salesOrderId, planAccess, lots);
    return <Dialog {...dialogShell(false, onClose)} title="Đã nhận đơn">
      <div className={s.success}>
        <p>Yêu cầu {code(request)} đã được nhận: {accepted.response?.acceptedCages ?? wholeNumber(values.cages)} lồng, giao ngày {formatDate(accepted.response?.pickupDate ?? values.pickupDate)}.</p>
        {(next || orderCode) && <p className={s.note}>{next?.note ?? `Mở đơn ${orderCode} để theo dõi giao hàng và lập hóa đơn.`}</p>}
        <div className={s.formFooter}>
          {orderCode && <Link className="text-sm font-medium text-primary underline" href={orderHref(orderCode)}>Xem đơn đặt hàng {orderCode}</Link>}
          <Button className="w-auto" variant={next ? "secondary" : "primary"} onClick={onClose}>Xong</Button>
          {next && <Link href={next.href} className={buttonClassName("primary", "w-auto")}><InterfaceIcon name={lots ? "receipt" : "calendar"} className="size-4" />{next.label}</Link>}
        </div>
      </div>
    </Dialog>;
  }
  return <Dialog {...dialogShell(mutation.pending, onClose)} title={`Nhận đơn ${code(request)}`}>
    <form className={s.form} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <p className={s.note}>{request.customer.name} · {request.productName} · thương lái đặt {max} lồng.{lots ? ` Bán từ ${lots.ids.length} lô còn dư (${kgText(lots.kg)}).` : ""}</p>
      <div className={s.formRow}>
        <UnitField label={`Số lồng nhận * (tối đa ${max})`} unit="lồng" decimals={0} required value={values.cages} disabled={mutation.pending} onChange={(cages) => setValues({ ...values, cages })} />
        <Field label="Ngày giao *" type="date" required min={earliest} value={values.pickupDate} disabled={mutation.pending} onChange={(event) => setValues({ ...values, pickupDate: event.target.value })} />
      </div>
      <label className="flex items-center gap-3 text-sm"><Switch checked={values.payLater} disabled={mutation.pending} onChange={(event) => setValues({ ...values, payLater: event.target.checked })} />Cho trả sau</label>
      <Note label="Ghi chú" maxLength={NOTE_MAX} value={values.note} disabled={mutation.pending} onChange={(event) => setValues({ ...values, note: event.target.value })} />
      <ErrorNotice error={formError ?? mutation.error} />
      {mutation.blocked && <p role="status" className={s.note}>Chưa chắc yêu cầu đã được nhận. Hãy đóng hộp thoại và tải lại danh sách để đối chiếu, không gửi lại.</p>}
      <div className={s.formFooter}>
        <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" type="submit" isPending={mutation.pending} disabled={mutation.blocked}>Nhận đơn</Button>
      </div>
    </form>
  </Dialog>;
}

/** "Gửi điều chỉnh": other cages (at most those agreed), price per kg and pickup day, with a message; the live line shows the kg and amount they come to. */
export function ProposeDialog({ request, kgPerCage, onClose, onChanged }: { request: c.PurchaseRequest; kgPerCage?: number; onClose(): void; onChanged(): void }) {
  const terms = termsOf(request, kgPerCage), today = businessToday(), earliest = request.workPlan && request.workPlan.workDate > today ? request.workPlan.workDate : today;
  const max = request.agreedCages || request.requestedCages;
  const [values, setValues] = useState({ cages: String(terms.cages), price: terms.pricePerKg ? String(terms.pricePerKg) : "", pickupDate: terms.pickupDate < today ? today : terms.pickupDate, note: "" });
  const [formError, setFormError] = useState<string>();
  const mutation = useMutation(), { notify } = useToast();
  const cages = wholeNumber(values.cages), price = wholeNumber(values.price);

  async function submit() {
    if (!cages || cages > max) { setFormError(`Số lồng đề xuất phải từ 1 đến ${max} lồng (không nhiều hơn thương lái đặt).`); return; }
    if (!price || price < 1) { setFormError("Nhập giá mỗi kg là số đồng chẵn lớn hơn 0."); return; }
    if (!values.pickupDate || values.pickupDate < earliest) { setFormError(`Ngày nhận phải từ ${formatDate(earliest)} trở đi.`); return; }
    if (cages === terms.cages && price === terms.pricePerKg && values.pickupDate === terms.pickupDate) { setFormError("Điều chỉnh phải khác điều kiện hiện tại ở số lồng, giá hoặc ngày nhận."); return; }
    const payload = c.proposeRequestSchema.safeParse({ cages, pricePerKg: price, pickupDate: values.pickupDate, note: values.note.trim() || null, rowVersion: request.rowVersion });
    if (!payload.success) { setFormError(`Lời nhắn tối đa ${NOTE_MAX} ký tự.`); return; }
    setFormError(undefined);
    if (await mutation.run(() => requestRepository.propose(request.id, payload.data))) {
      notify({ tone: "success", title: `Đã gửi điều chỉnh yêu cầu ${code(request)}.`, description: "Đang chờ thương lái trả lời." });
      onChanged(); onClose();
    }
  }
  return <Dialog {...dialogShell(mutation.pending, onClose)} title={`Gửi điều chỉnh ${code(request)}`}>
    <form className={s.form} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <p className={s.note}>Hiện tại: {terms.cages} lồng{terms.pricePerKg ? ` · ${money(terms.pricePerKg)}/kg` : ""} · nhận {formatDate(terms.pickupDate)}. Thương lái sẽ đồng ý hoặc gửi lại.</p>
      <div className={s.formRow}>
        <UnitField label={`Số lồng * (tối đa ${max})`} unit="lồng" decimals={0} required value={values.cages} disabled={mutation.pending} onChange={(next) => setValues({ ...values, cages: next })} />
        <MoneyField label="Giá mỗi kg *" required min={1} autoThousands value={values.price} disabled={mutation.pending} onChange={(next) => setValues({ ...values, price: next })} />
      </div>
      <Field label="Ngày nhận *" type="date" required min={earliest} value={values.pickupDate} disabled={mutation.pending} onChange={(event) => setValues({ ...values, pickupDate: event.target.value })} />
      <p className={s.preview} aria-live="polite">{previewText(cages && cages <= max ? cages : undefined, price, terms.kgPerCage) ?? "Nhập số lồng và giá để xem số kg, thành tiền ước tính."}</p>
      <Note label="Lời nhắn cho thương lái" maxLength={NOTE_MAX} value={values.note} disabled={mutation.pending} onChange={(event) => setValues({ ...values, note: event.target.value })} />
      <ErrorNotice error={formError ?? mutation.error} />
      {mutation.blocked && <p role="status" className={s.note}>Chưa chắc điều chỉnh đã được gửi. Hãy đóng hộp thoại và tải lại danh sách để đối chiếu, không gửi lại.</p>}
      <div className={s.formFooter}>
        <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" type="submit" isPending={mutation.pending} disabled={mutation.blocked}>Gửi điều chỉnh</Button>
      </div>
    </form>
  </Dialog>;
}

const PRODUCT_IN_USE = 101;
/** "+ Lập yêu cầu thay khách": the Owner records a request for a customer who ordered by phone or in person. A retry carries the same operation id, so it never makes a second request. */
export function PlaceDialog({ onClose, onPlaced }: { onClose(): void; onPlaced(request: c.PurchaseRequest): void }) {
  const { identity } = useApiWorkspace(), { notify } = useToast();
  const { kgPerCage } = useKgPerCage(identity.subjectType === "CooperativeOwner" ? identity.accountId : undefined);
  const [operationId] = useState(() => crypto.randomUUID());
  const [customer, setCustomer] = useState<OrderCustomer | null>(null);
  const [values, setValues] = useState({ productId: "", cages: "", price: "", pickupDate: businessToday(), note: "" });
  const [formError, setFormError] = useState<string>();
  const mutation = useMutation();
  const catalog = useRemote(useMemo(() => (signal: AbortSignal) => productRepository.read("list", {}, z.array(productSchema), signal), []));
  const choices = catalog.data?.filter((item) => item.statusId === PRODUCT_IN_USE) ?? [];
  const cages = wholeNumber(values.cages), price = wholeNumber(values.price);

  async function submit() {
    if (!customer) { setFormError("Chọn khách hàng."); return; }
    if (!values.productId) { setFormError("Chọn sản phẩm."); return; }
    if (!cages) { setFormError("Nhập số lồng là số nguyên lớn hơn 0."); return; }
    if (values.price.trim() && !price) { setFormError("Giá mỗi kg phải là số đồng chẵn lớn hơn 0, hoặc để trống để dùng giá bán của sản phẩm."); return; }
    if (!values.pickupDate || values.pickupDate < businessToday()) { setFormError("Ngày nhận phải từ hôm nay trở đi."); return; }
    const payload = c.placeForCustomerSchema.safeParse({ customerId: customer.id, productId: values.productId, requestedCages: cages, pickupDate: values.pickupDate, pricePerKg: price ?? null, note: values.note.trim() || null, clientOperationId: operationId });
    if (!payload.success) { setFormError(`Ghi chú tối đa ${NOTE_MAX} ký tự.`); return; }
    setFormError(undefined);
    const placed = await mutation.run(() => requestRepository.place(payload.data));
    if (!placed) return;
    notify({ tone: "success", title: `Đã lập yêu cầu mua${placed.request.code ? ` ${placed.request.code}` : ""} cho ${customer.name}.` });
    onPlaced(placed.request); onClose();
  }
  return <Dialog {...dialogShell(mutation.pending, onClose)} title="Lập yêu cầu mua thay khách">
    <form className={s.form} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div><span className="block text-xs font-medium text-text-muted">Khách hàng *</span><div className="mt-1"><OrderCustomerPicker customer={customer} walkIn={false} noWalkIn onPick={setCustomer} onWalkIn={() => undefined} /></div></div>
      <Select label="Sản phẩm *" required value={values.productId} disabled={mutation.pending || catalog.loading} onChange={(event) => setValues({ ...values, productId: event.target.value })}>
        <option value="">{catalog.loading ? "Đang tải sản phẩm..." : "Chọn sản phẩm"}</option>{choices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
      <div className={s.formRow}>
        <UnitField label="Số lồng *" unit="lồng" decimals={0} required value={values.cages} disabled={mutation.pending} onChange={(next) => setValues({ ...values, cages: next })} />
        <MoneyField label="Giá mỗi kg" min={1} autoThousands value={values.price} disabled={mutation.pending} onChange={(next) => setValues({ ...values, price: next })} />
      </div>
      <p className={s.preview} aria-live="polite">{previewText(cages, price, kgPerCage ?? null) ?? (price ? "" : "Để trống giá thì dùng giá bán mỗi kg của sản phẩm.")}</p>
      <Field label="Ngày nhận *" type="date" required min={businessToday()} value={values.pickupDate} disabled={mutation.pending} onChange={(event) => setValues({ ...values, pickupDate: event.target.value })} />
      <Note label="Ghi chú" maxLength={NOTE_MAX} value={values.note} disabled={mutation.pending} onChange={(event) => setValues({ ...values, note: event.target.value })} />
      <ErrorNotice error={formError ?? mutation.error ?? catalog.error} />
      {mutation.blocked && <p role="status" className={s.note}>Chưa chắc yêu cầu đã được lập. Hãy đóng hộp thoại và tải lại danh sách để kiểm tra, không lập lại.</p>}
      <div className={s.formFooter}>
        <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={onClose}>Bỏ qua</Button>
        <Button className="w-auto" type="submit" isPending={mutation.pending} disabled={mutation.blocked || catalog.loading}>Lập yêu cầu</Button>
      </div>
    </form>
  </Dialog>;
}

