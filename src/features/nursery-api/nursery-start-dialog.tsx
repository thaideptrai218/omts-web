"use client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { UnitField } from "@/components/form/number-fields";
import { Dialog } from "@/components/ui/dialog";
import { ErrorNotice, Field, Note, Select, Skeleton, businessToday, useRemote } from "@/features/operations/ui";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { ZoneRow } from "@/features/zones-api/zone-model";
import { quantityText, type NurseryDetail } from "./contracts";
import { nurseryMultipart, nurseryService } from "./service";
import { NurseryPhotoField, type NurseryPhotoDraft } from "./nursery-photo-field";
import { NurseryReviewTable } from "./nursery-review-table";
import { useNurseryMutation } from "./use-nursery-mutation";
import { nurseryDisplayText } from "./nursery-display-text";
import { nurseryQuantityValue } from "./nursery-quantity-value";
import { useToast } from "@/components/ui/toast-provider";
import { RecordCrewReadOnly, outsiderCountOf, planCrewOf } from "@/features/cultivation-api/record-crew-readonly";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { LockNowForFailure } from "@/features/work-day-plans/lock-now-button";
import { PlanChooserDialog } from "@/features/work-day-plans/plan-chooser-dialog";
import { PlanFactsRow } from "@/features/work-day-plans/plan-facts-row";
import { crewAssignmentNotice } from "@/features/cultivation-api/record-crew-assignment-notice";

/**
 * `initialLotId` starts the form with that seed lot chosen (a link from the Lô giống screen); a lot the zone does not offer leaves the choice empty and the form asks for it.
 * `fromPlan` (a Ươm giống Start plan, read with its people) fixes the zone, the seed lot, the day, the person in charge and the crew: they are shown read-only from the plan and only the plan id and the
 * pieces taken are sent (the pieces start at what the plan expects). A plan made before plans named a lot keeps the lot and day fields.
 */
export function NurseryStartDialog({ zones, initialZone, initialLotId = "", fromPlan, onClose, onSaved }: { zones: readonly Pick<ZoneRow, "id" | "code" | "name">[]; initialZone: string; initialLotId?: string; fromPlan?: WorkDayPlan; onClose(): void; onSaved(batch: NurseryDetail): void }) {
  const [zoneId, setZoneId] = useState(zones.some(zone => zone.id === initialZone) ? initialZone : zones[0]?.id ?? "");
  return <Dialog open size="xl" title="Bắt đầu ươm giống" onOpenChange={open => { if (!open) onClose(); }} onCloseRequest={onClose} dismissible={false}>
    <StartForm key={zoneId} zones={zones} zoneId={zoneId} initialLotId={initialLotId} fromPlan={fromPlan} onZone={setZoneId} onClose={onClose} onSaved={onSaved} />
  </Dialog>;
}
function StartForm({ zones, zoneId, initialLotId, fromPlan, onZone, onClose, onSaved }: { zones: readonly Pick<ZoneRow, "id" | "code" | "name">[]; zoneId: string; initialLotId: string; fromPlan?: WorkDayPlan; onZone(id: string): void; onClose(): void; onSaved(batch: NurseryDetail): void }) {
  const lots = useRemote(useCallback((signal: AbortSignal) => nurseryService.lots(zoneId, signal), [zoneId]));
  const planLot = fromPlan?.sourceSeedLot ?? undefined, locked = !!fromPlan && !!planLot;
  const startQuantity = locked && fromPlan.expectedQuantity != null ? String(fromPlan.expectedQuantity) : "";
  const [lotId, setLotId] = useState(planLot?.id ?? initialLotId), [quantity, setQuantity] = useState(startQuantity), [date, setDate] = useState(() => fromPlan && (locked || fromPlan.workDate < businessToday()) ? fromPlan.workDate : businessToday()), [note, setNote] = useState("");
  const [photos, setPhotos] = useState<NurseryPhotoDraft[]>([]), [photoBusy, setPhotoBusy] = useState(false), [review, setReview] = useState(false), [error, setError] = useState<string>();
  const { notify } = useToast(), mutation = useNurseryMutation(), confirmation = useActionDialog(), lot = lots.data?.lots.find(item => item.id === lotId);
  const zone = zones.find(item => item.id === zoneId);
  // The person in charge and the crew come from the plan and are not chosen here; without a plan the API takes the signed-in user.
  const responsible = locked ? "" : fromPlan?.responsible?.id ?? "", responsibleName = fromPlan?.responsible?.name ?? "Bạn (người ghi nhận)";
  // The pieces leave the lot's stock at the start (no negative stock): above what is on hand is refused here, before the review, as well as by the backend.
  const typed = nurseryQuantityValue(quantity);
  const overStock = lot && lot.onHand != null && Number.isFinite(typed) && typed > lot.onHand ? `Số mảnh: lô ${lot.code} chỉ còn ${quantityText(lot.onHand, lot.unit)} trong kho. Nhập tối đa ${quantityText(lot.onHand, lot.unit)}.` : undefined;
  async function leave(action: () => void) { if (!mutation.busy() && !photoBusy && (!(quantity !== startQuantity || note || photos.length || lotId !== (planLot?.id ?? initialLotId)) || await confirmation.confirm("Bỏ thông tin ươm giống chưa lưu?"))) action(); }
  function validate() {
    if (!lot) return locked ? `Lô giống ${planLot?.code ?? ""} của kế hoạch không còn tồn kho. Hãy sửa kế hoạch.` : "Lô giống: chọn lô giống trong kho.";
    if (!quantity || !Number.isFinite(nurseryQuantityValue(quantity)) || nurseryQuantityValue(quantity) <= 0) return "Số mảnh: nhập số lớn hơn 0, tối đa 2 chữ số thập phân.";
    if (overStock) return overStock;
    if (locked && date > businessToday()) return "Chưa đến ngày làm của kế hoạch nên chưa bắt đầu ươm được.";
    if (!date || date > businessToday()) return "Ngày bắt đầu: chọn ngày không sau hôm nay.";
    if (photos.length < 1 || photos.length > 3) return "Ảnh: cần từ 1 đến 3 ảnh hiện trường.";
    return undefined;
  }
  async function submit() {
    if (mutation.busy() || mutation.blocked || photoBusy) return;
    const found = validate(); setError(found); if (found) return;
    if (!review) { setReview(true); return; }
    const result = await mutation.run(() => nurseryService.save("create", zoneId, nurseryMultipart({ quantity: nurseryQuantityValue(quantity), note, ...(fromPlan ? { workDayPlanId: fromPlan.id } : {}), ...(locked ? {} : { seedLotId: lotId, startDate: date, ...(responsible ? { responsibleAccountId: responsible } : {}) }) }, photos.map(photo => photo.file))));
    if (result) {
      const crewNotice = crewAssignmentNotice(result.crewAssignment);
      if (crewNotice) notify({ tone: result.crewAssignment?.skipped.length ? "warning" : "info", title: crewNotice });
      onSaved(result);
    }
  }
  return <form noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>{confirmation.dialog}
    <p className="mb-3 text-sm font-medium">Bước {review ? "2/2 · Xem lại và xác nhận" : "1/2 · Thông tin ươm giống"}</p>
    <fieldset disabled={mutation.pending || mutation.blocked || photoBusy} className="min-w-0 space-y-3">
      {!review ? <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(0,1fr)_232px]"><div className="min-w-0 space-y-3">
        {locked && <PlanFactsRow plan={fromPlan} facts={[["Vùng ươm", zone ? `${zone.code} · ${zone.name}` : undefined], ["Ngày bắt đầu ươm", date.split("-").reverse().join("/")],
          ["Lô giống", lot ? `${lot.code} · ${lot.itemName}` : planLot?.code], ["Số mảnh dự kiến", fromPlan.expectedQuantity == null ? undefined : quantityText(fromPlan.expectedQuantity)]]} />}
        {!locked && fromPlan && <p className="text-sm" role="status">Theo kế hoạch <strong>{fromPlan.code}</strong> · ngày {fromPlan.workDate.split("-").reverse().join("/")}</p>}
        {!locked && <Select label="Vùng ươm" value={zoneId} disabled={!!fromPlan} onChange={event => void leave(() => onZone(event.target.value))}>{zones.map(zone => <option key={zone.id} value={zone.id}>{zone.code} · {zone.name}</option>)}</Select>}
        {lots.loading ? <Skeleton /> : lots.error ? <><ErrorNotice error={nurseryDisplayText(lots.error)} /><Button key="retry-start-lots" type="button" variant="secondary" onClick={lots.reload}>Tải lại lô giống</Button></> : locked ? null : <Select label="Lô giống trong kho" value={lotId} onChange={event => setLotId(event.target.value)}><option value="">Chọn lô giống</option>{lots.data?.lots.filter(item => (item.onHand ?? 0) > 0).map(item => <option key={item.id} value={item.id}>{item.code} · {item.itemName} · Tồn {quantityText(item.onHand, item.unit)}</option>)}</Select>}
        {!locked && !lots.loading && !lots.error && !lots.data?.lots.length && <p className="text-sm">Không có lô giống còn tồn kho trong vùng này.</p>}
        <div className="grid gap-3 sm:grid-cols-2"><UnitField label="Số mảnh vào ươm" unit="mảnh" decimals={2} min={0} value={quantity} onChange={setQuantity} required hint={lot?.onHand != null ? `Tồn kho của lô: ${quantityText(lot.onHand, lot.unit)}` : undefined} error={overStock} />{!locked && <Field label="Ngày bắt đầu ươm *" type="date" value={date} onChange={event => setDate(event.target.value)} max={businessToday()} required />}</div>
        <Note label="Ghi chú" value={note} onChange={event => setNote(event.target.value)} maxLength={1000} />
        <RecordCrewReadOnly plan={fromPlan} responsible={responsibleName} crew={fromPlan ? planCrewOf(fromPlan) : []} outsiders={fromPlan ? outsiderCountOf(fromPlan) : 0} />
      </div>
        <NurseryPhotoField photos={photos} onChange={setPhotos} onBusy={setPhotoBusy} />
      </div> : <NurseryReviewTable rows={[["Vùng ươm", zone ? `${zone.code} · ${zone.name}` : "—"], ["Lô giống", lot?.code], ["Nhà cung cấp", lot?.supplierName ?? "—"], ["Số mảnh vào ươm", quantityText(nurseryQuantityValue(quantity))], ["Ngày bắt đầu", date.split("-").reverse().join("/")], ["Tồn trước khi ươm", quantityText(lot?.onHand, lot?.unit)], ["Tồn sau khi ươm", lot?.onHand == null ? "—" : quantityText(lot.onHand - nurseryQuantityValue(quantity), lot.unit)], ["Người phụ trách", responsibleName], ["Ảnh hiện trường", `${photos.length} ảnh`], ["Ghi chú", nurseryDisplayText(note) || "—"]]} />}
    </fieldset>
    <ErrorNotice error={nurseryDisplayText(error ?? mutation.error)} />
    <LockNowForFailure failure={mutation.failure} plan={fromPlan} onLocked={mutation.reviewed} />
    {mutation.blocked && <p role="alert" className="text-sm">Hãy đóng cửa sổ và tải lại danh sách để đối chiếu kết quả trước khi ghi lại.</p>}
    <div className="mt-4 flex flex-wrap justify-end gap-2"><Button key="cancel-start" type="button" variant="secondary" className="w-auto" disabled={mutation.pending || photoBusy} onClick={() => void leave(onClose)}>Bỏ qua</Button>
      {review && <Button key="back-start" type="button" variant="secondary" className="w-auto" disabled={mutation.pending} onClick={() => setReview(false)}>Quay lại</Button>}
      <Button key={review ? "confirm-start" : "review-start"} type="submit" className="w-auto" isPending={mutation.pending} disabled={mutation.blocked || photoBusy}>{review ? "Xác nhận bắt đầu ươm" : "Tiếp tục"}</Button></div>
  </form>;
}

/**
 * "+ Bắt đầu ươm": a batch is started only from a work-day plan of the zone, so the open Ươm giống plans of the zones the user may start in are offered first and the form opens on the chosen one.
 * Without a plan to choose the dialog says "Cần kế hoạch ngày làm" and links to the calendar.
 */
export function NurseryStartEntry({ zones, initialLotId, onClose, onSaved }: { zones: readonly Pick<ZoneRow, "id" | "code" | "name">[]; initialLotId?: string; onClose(): void; onSaved(batch: NurseryDetail): void }) {
  const [plan, setPlan] = useState<WorkDayPlan>();
  const zoneIds = zones.map(zone => zone.id);
  return plan ? <NurseryStartDialog zones={zones} initialZone={plan.zone.id} initialLotId={initialLotId} fromPlan={plan} onClose={onClose} onSaved={onSaved} />
    : <PlanChooserDialog kind="Nursery" zoneIds={zoneIds} onPick={setPlan} onClose={onClose} />;
}
