"use client";
import { useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { NurseryReviewTable } from "@/features/nursery-api/nursery-review-table";
import { ErrorNotice, businessToday, useMutation } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { useCycleProducts } from "./cycle-product-choices";
import { CycleProductSelect, CycleStartFields } from "./cycle-start-fields";
import { cycleStartFailure, cycleStartForm, cycleStartRangeErrors, emptyCycleStart, validateCycleStart, type CycleStartErrors, type CycleStartValues } from "./cycle-start-model";
import { writeCycle } from "./repository";

const started = z.object({ cycle: z.object({ id: z.guid() }) });
const amount = (text: string, unit: string) => `${Number(text.replace(",", ".")).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ${unit}`;

/**
 * "Bắt đầu chu kỳ nuôi": a cycle is "raft X farms oyster kind Y from day Z". It is created by hand on an empty raft in use with the kind, the planned total yield, the optional pieces of seed expected and
 * the start date; it is not bound to one nursery batch, any ready batch of the same kind seeds it later (and the first seeding of a raft with no cycle opens one by itself). Step 1 collects them, step 2
 * reviews before the multipart submit. `onStarted` receives the id of the new cycle so the screen can open it.
 */
export function CycleStartDialog({ raftId, raftCode, zoneLabel, onClose, onStarted }: { raftId: string; raftCode: string; zoneId?: string; zoneLabel: string; onClose(): void; onStarted(cycleId: string | undefined): void }) {
  const products = useCycleProducts();
  const [values, setValues] = useState<CycleStartValues>(() => emptyCycleStart(businessToday()));
  const [review, setReview] = useState(false), [errors, setErrors] = useState<CycleStartErrors>({});
  const mutation = useMutation(), confirmation = useActionDialog();
  const product = products.products.find(item => item.id === values.productId);
  const server = mutation.failure ? cycleStartFailure(mutation.failure, mutation.error) : undefined;
  const rangeErrors = cycleStartRangeErrors(values), outOfRange = !!Object.keys(rangeErrors).length;
  const fieldErrors: CycleStartErrors = { ...errors, ...rangeErrors, ...server?.errors };
  const form = useRef<HTMLFormElement>(null);
  // A refusal that names an input sends the user back to step 1, where the message sits at that input.
  const reviewing = review && !Object.keys(server?.errors ?? {}).length;
  const dirty = !!(values.productId || values.targetYieldKg || values.expectedSeedQuantity || values.note);
  const edit = (key: keyof CycleStartValues, value: string) => { mutation.reviewed(); setErrors(current => ({ ...current, [key]: undefined })); setValues(current => ({ ...current, [key]: value })); };
  const leave = async () => { if (!mutation.busy() && (!dirty || await confirmation.confirm("Bỏ thông tin chu kỳ nuôi chưa lưu?"))) onClose(); };

  async function submit() {
    if (mutation.busy() || mutation.blocked) return;
    const found = validateCycleStart(values, businessToday()); setErrors(found);
    // Text that is not a number never reaches the values; the input itself says what is wrong with it.
    const unread = Array.from(form.current?.querySelectorAll<HTMLInputElement>("input[inputmode]") ?? []).some(input => input.value.trim() && !input.validity.valid);
    if (Object.keys(found).length || unread) { setReview(false); return; }
    if (!reviewing) { mutation.reviewed(); setReview(true); return; }
    const result = await mutation.run(() => writeCycle("start", raftId, cycleStartForm(values)));
    if (result !== undefined) onStarted(started.safeParse(result).data?.cycle.id);
  }
  const productSelect = <CycleProductSelect products={products.products} loading={products.loading} error={products.error} onReload={products.reload} value={values.productId} onChange={id => edit("productId", id)} message={fieldErrors.productId} />;
  return <Dialog open size="lg" title={`Bắt đầu chu kỳ nuôi · ${raftCode}`} dismissible={false} onCloseRequest={() => void leave()} onOpenChange={open => { if (!open) void leave(); }}>{confirmation.dialog}
    <form ref={form} noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <p className="mb-3 text-sm font-medium">Bước {reviewing ? "2/2 · Xem lại và xác nhận" : "1/2 · Thông tin chu kỳ"}</p>
      <fieldset disabled={mutation.pending || mutation.blocked} className="min-w-0 space-y-3">
        {reviewing ? <NurseryReviewTable rows={[["Bè nuôi", raftCode], ["Loại hàu nuôi", product?.name ?? "—"], ["Số mảnh giống dự kiến", values.expectedSeedQuantity.trim() ? amount(values.expectedSeedQuantity, "mảnh") : "Chưa nhập"],
          ["Sản lượng dự kiến", amount(values.targetYieldKg, "kg")], ["Ngày bắt đầu", formatVietnameseDate(values.startDate)], ...(values.note.trim() ? [["Ghi chú", values.note.trim()] as const] : [])]} />
          : <CycleStartFields raftCode={raftCode} zoneLabel={zoneLabel} values={values} errors={fieldErrors} onValue={edit} productSelect={productSelect} />}
      </fieldset>
      {reviewing && <p className="text-xs text-text-muted">Đợt ươm nào đã xong và cùng loại hàu cũng thả được vào bè; số mảnh thả thật ghi ở bước Thả giống.</p>}
      <ErrorNotice error={server && !Object.keys(server.errors).length ? server.general : undefined} />
      {mutation.blocked && <p role="alert" className="text-sm">Hãy đóng cửa sổ và tải lại danh sách để đối chiếu kết quả trước khi ghi lại.</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2"><Button key="cancel-start-cycle" type="button" variant="secondary" className="w-auto" disabled={mutation.pending} onClick={() => void leave()}>Bỏ qua</Button>
        {reviewing && <Button key="back-start-cycle" type="button" variant="secondary" className="w-auto" disabled={mutation.pending} onClick={() => setReview(false)}>Quay lại</Button>}
        <Button key={reviewing ? "confirm-start-cycle" : "review-start-cycle"} type="submit" className="w-auto" isPending={mutation.pending} disabled={mutation.blocked || !reviewing && (!products.products.length || outOfRange)}>{reviewing ? "Xác nhận bắt đầu chu kỳ" : "Tiếp tục"}</Button></div>
    </form></Dialog>;
}
