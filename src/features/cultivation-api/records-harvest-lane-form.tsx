"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { useToast } from "@/components/ui/toast-provider";
import { CollapsibleSection } from "@/components/ui/management-screen/management-table";
import { Button } from "@/components/ui/button";
import { PhotoPicker } from "@/components/form/photo-picker";
import { photoValidationMessage } from "@/components/form/photo-compression";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { lotWeighHref } from "@/features/harvest-lots/lot-labels";
import { operationAllowed } from "@/features/operations/permissions";
import { useOperationEditor } from "@/features/operations/use-operation-editor";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { HarvestPlanTarget } from "@/features/harvest-plans/plan-logic";
import { earlyHarvestQuestion } from "@/features/harvest-plans/plan-maturity";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { farmingFieldError } from "./farming-problem";
import { HarvestCycleProductBanner } from "./harvest-cycle-product-banner";
import { HarvestEstimateHint, harvestEstimate } from "./harvest-estimate-hint";
import { LanePicker } from "@/features/farming-management/lane-picker";
import { harvestPickerLanes } from "./harvest-lane-choices";
import { laneSummary } from "./harvest-lane-ranges";
import { harvestRemainingByLane, shownHarvestPercents } from "./harvest-lane-remaining-percent";
import { HarvestPlanSummary } from "./harvest-plan-summary";
import { HarvestProductLines, blankLine, linesPayload, linesProblem, linesTotals, useHarvestProducts, type HarvestLine } from "./harvest-product-lines";
import { harvestWarningTexts } from "./harvest-warning-text";
import { crewAssignmentNotice } from "./record-crew-assignment-notice";
import { RecordCrewReadOnly, outsiderCountOf, planCrewOf } from "./record-crew-readonly";
import { RecordLanePercentFields } from "./record-lane-percent-fields";
import { lanePercentsProblem, selectedLanePercents } from "./record-lane-percents";
import { overRemainingPercentProblem } from "./seeding-lane-remaining-percent";
import flowStyles from "./cultivation-flow.module.css";
import * as c from "./records-contracts";
import { EditorFrame, harvestRepo } from "./records-shared";

/** The first field of the form the check refused, in the words of the screen, so the message never says only "thông tin chưa hợp lệ". */
export function harvestInvalidFieldText(error: z.ZodError): string {
  const field = error.issues[0]?.path[0];
  switch (field) {
    case "productLines": return "Sản phẩm thu hoạch: chọn sản phẩm và nhập số lồng lớn hơn 0, tối đa 2 số lẻ (được nhập 0,5).";
    case "laneNumbers": return "Làn thu hoạch: chọn ít nhất một làn thu được.";
    case "finishedLaneNumbers": return "Làn đã thu hết phải nằm trong các làn của chuyến này.";
    case "cageCount": return "Số lồng thu hoạch phải lớn hơn 0, tối đa 100.000 và có tối đa 2 số lẻ (được nhập 0,5).";
    case "estimatedKg": return "Kg ước tính phải lớn hơn 0 và có tối đa 2 số lẻ nếu nhập; để trống để tính theo số lồng.";
    default: return "Thông tin chuyến thu hoạch chưa hợp lệ. Hãy kiểm tra lại các trường đã nhập.";
  }
}

/** What the form needs of the KHT line it records: its code, the raft, what it expects and the orders the plan serves. */
export type HarvestLineTarget = Pick<HarvestPlanTarget, "lineId" | "planCode" | "raftCode" | "expectedProductId" | "expectedCageCount"> & Partial<Pick<HarvestPlanTarget, "expectedHarvestDate" | "orders">>;

/**
 * "Thu hoạch" of a KHT line, the one harvest form (a harvest is recorded only from the work-day plan of its line): pick the lanes of the raft that were harvested (grid, range, shift-click) with the percent taken
 * from each, tick the lanes harvested to the end ("thu hết"), then the cages and kg estimate of the one product line and the photos. The head shows the KHT, its order and the work-day plan (KNL) read-only, and the
 * crew is the plan's. The cages never pass what the line expects (owner rule); the cycle target is only a plan. After the save the next step is weighing the lot cage by cage; warnings of the lot come back as notices.
 */
export function HarvestLaneForm({ zoneId, raftId, data, target, workPlan, onClose, onSaved }: {
  zoneId: string; raftId: string;
  /** The raft's harvest screen data: its lanes, cycle and kg per cage. */
  data: z.infer<typeof c.harvestList>;
  target: HarvestLineTarget; workPlan: WorkDayPlan; onClose(): void; onSaved(): void;
}) {
  const cycleProductId = target.expectedProductId ?? data.cycleProductId ?? data.cycle?.productId ?? undefined, cycleProductName = data.cycleProductName ?? data.cycle?.productName ?? undefined;
  const [lanes, setLanes] = useState<number[]>([]), [finished, setFinished] = useState<number[]>([]);
  const [lines, setLines] = useState<HarvestLine[]>(() => [{ ...blankLine(), productId: cycleProductId ?? "", cages: target.expectedCageCount != null ? String(target.expectedCageCount) : "" }]);
  const [started] = useState(() => JSON.stringify(lines.map(line => [line.productId, line.cages])));
  // The cycle's own product stays offered even when it is no longer sold: the lot carries it.
  const products = useHarvestProducts(cycleProductId ? [{ productId: cycleProductId, productCode: "", productName: cycleProductName ?? "" }] : []);
  const [error, setError] = useState<string>(), [photos, setPhotos] = useState<File[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false), [photoError, setPhotoError] = useState<string>();
  const [percents, setPercents] = useState<Record<string, string>>({}), [percentError, setPercentError] = useState<string>();
  const [savedLot, setSavedLot] = useState<{ code: string }>();
  const { notify } = useToast(), router = useRouter(), { identity, permissions } = useApiWorkspace();
  // After the save, closing the window (any way) tells the screen behind it to reload.
  const dirty = !!lanes.length || JSON.stringify(lines.map(line => [line.productId, line.cages])) !== started || lines.some(line => line.kg) || !!photos.length || Object.keys(percents).length > 0;
  const editor = useOperationEditor(() => (savedLot ? onSaved() : onClose()), !savedLot && dirty, photoBusy);
  const mayInvoice = operationAllowed("sales-invoices", identity, permissions.functionPermissions, "Create", zoneId);
  const orders = target.orders ?? [];
  const totals = linesTotals(lines), allKgTyped = lines.length > 0 && lines.every(line => line.kg.trim() !== "");
  // More cages than the plan line expects is only a warning: the owner decides, the API never refuses it.
  const maxCages = target.expectedCageCount ?? undefined, estimate = harvestEstimate(totals.cages, allKgTyped ? String(totals.kg) : "", data.averageKgPerCage);
  const overPlan = maxCages != null && totals.cages > maxCages ? `Vượt kế hoạch: ${fmt(totals.cages)} lồng, kế hoạch dự kiến ${fmt(maxCages)} lồng.` : undefined;
  const productName = products.products.find(row => row.id === lines[0]?.productId)?.name ?? cycleProductName;

  // Picking a lane fills "Phần trăm thu thêm" with what is left on it (100% for an untouched lane); the supervisor only edits the lanes not fully harvested.
  const remainingByLane = harvestRemainingByLane(data.lanes), shownPercents = shownHarvestPercents(lanes, percents, remainingByLane);

  // A lane taking less than what is left is not finished: lowering its percent unticks "thu hết", and typing the remaining percent again ticks it. The tick can still be changed by hand.
  function changePercents(next: Record<string, string>) {
    setPercents(next); setPercentError(undefined);
    setFinished(previous => {
      const ended = new Set(previous);
      for (const lane of lanes) {
        if (next[lane] === shownPercents[lane]) continue;
        const typed = Number((next[lane] ?? "").replace(",", ".")), left = remainingByLane[String(lane)] ?? 100;
        if (next[lane] === "" || !Number.isFinite(typed)) continue;
        if (typed < left) ended.delete(lane); else ended.add(lane);
      }
      return [...ended].sort((a, b) => a - b);
    });
  }
  function done(saved: z.infer<typeof c.harvestSaved>) {
    notify({ tone: "success", title: `Đã ghi nhận thu hoạch ${saved.lot.lotCode}.`, ...(saved.everySeededLaneHarvested ? { description: "Tất cả làn đã thu xong. Có thể kết thúc chu kỳ." } : {}) });
    const crewNotice = crewAssignmentNotice(saved.crewAssignment);
    if (crewNotice) notify({ tone: saved.crewAssignment?.skipped.length ? "warning" : "info", title: crewNotice });
    for (const text of harvestWarningTexts(saved.warnings)) notify({ tone: "warning", title: text });
    setSavedLot({ code: saved.lot.lotCode });
  }
  async function save() {
    const linesBad = linesProblem(lines, true);
    if (linesBad) { setError(linesBad); return; }
    const bad = photoValidationMessage(photos.length, false), percentBad = lanePercentsProblem(lanes, shownPercents) ?? overRemainingPercentProblem(lanes, shownPercents, remainingByLane, "thu");
    setPhotoError(bad); setPercentError(percentBad);
    if (bad || percentBad || photoBusy) return;
    const parsed = c.harvestValues.safeParse({ lanePercents: selectedLanePercents(lanes, shownPercents), laneNumbers: lanes, finishedLaneNumbers: finished, cageCount: totals.cages, estimatedKg: null, productLines: linesPayload(lines),
      harvestPlanLineId: target.lineId, workDayPlanId: workPlan.id });
    if (!parsed.success) { setError(harvestInvalidFieldText(parsed.error)); return; }
    setError(undefined);
    // Too early for the oysters: only a question to confirm, the harvest is never refused for it.
    const early = earlyHarvestQuestion(target.expectedHarvestDate);
    const saved = await editor.submit(`${early ? `${early} ` : ""}${overPlan ? `${overPlan} ` : ""}Ghi nhận ${fmt(totals.cages)} lồng từ ${laneSummary(lanes).toLowerCase()}${finished.length ? `; đã thu hết ${laneSummary(finished).toLowerCase()}` : ""}?`,
      () => harvestRepo.upload("harvest-record", photos, parsed.data, c.harvestSaved, raftId, zoneId));
    if (saved) done(saved);
  }

  if (savedLot) return <EditorFrame size="xl" title={`Đã thu hoạch bè ${target.raftCode}`} editor={editor}>
    <div className="space-y-4">
      <p role="status" className="text-sm">Lô <strong>{savedLot.code}</strong> đang chờ cân. Bước tiếp theo là cân từng lồng tại cảng, ở tab Cân của lô.</p>
      {mayInvoice && orders.length > 0 && <p className="text-sm text-text-muted">Cân xong, mở lô này và bấm Lập hóa đơn giao khách.</p>}
      <div className={flowStyles.harvestFormFooter}>
        <Button key="close-harvest" type="button" variant="secondary" onClick={() => void editor.close()}>Để sau</Button>
        <Button key="weigh-harvest" type="button" onClick={() => router.push(lotWeighHref(savedLot.code))}>Cân lô ngay</Button>
      </div>
    </div>
  </EditorFrame>;
  return <EditorFrame size="xl" title={`Thu hoạch bè ${target.raftCode}`} editor={editor} error={error}>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={editor.disabled} className="grid gap-3">
        <dl className="grid gap-x-6 gap-y-2 rounded-control border border-border bg-surface-subtle p-3 text-sm sm:grid-cols-2" aria-label="Kế hoạch thu hoạch">
          <div><dt className="text-xs text-text-muted">Kế hoạch thu hoạch</dt><dd>{target.planCode}</dd></div>
          <div><dt className="text-xs text-text-muted">Kế hoạch ngày làm</dt><dd>{workPlan.code}</dd></div>
          <div><dt className="text-xs text-text-muted">Sản phẩm</dt><dd>{productName ?? (products.loading ? "Đang tải…" : "Sản phẩm của chu kỳ")}</dd></div>
          {orders.length > 0 && <div><dt className="text-xs text-text-muted">Đơn và khách</dt><dd>{orders.map(order => <span key={order.code} className="block">{order.code}{order.customer?.name ? ` · ${order.customer.name}` : ""}</span>)}</dd></div>}
        </dl>
        {data.cycle && <HarvestCycleProductBanner cycle={data.cycle} />}
        <HarvestPlanSummary data={data} extraKg={estimate.effective} />
        <CollapsibleSection title="Làn thu hoạch" description="Chọn các làn đã thu trong chuyến này. Làn mới chọn được tích thu hết; giảm phần trăm thu thì bỏ tích." columns={1}>
          <LanePicker lanes={harvestPickerLanes(data.lanes)} values={lanes} onChange={setLanes} finished={finished} onFinishedChange={setFinished} finishedByDefault label="Làn thu hoạch *"
            selectAllLabel="Chọn tất cả làn thu được" pickedLabel="Thu lần này" disabled={editor.disabled || !data.canRecordHarvest}
            emptyMessage="Chưa có làn nào thu hoạch được. Làn cần được thả giống và đang hoạt động." />
          <RecordLanePercentFields lanes={lanes} values={shownPercents} onChange={changePercents} kind="harvest" remaining={remainingByLane} error={percentError || farmingFieldError(editor.mutation.failure?.problem, "LanePercent")} />
        </CollapsibleSection>
        <CollapsibleSection title="Nhân viên cùng thu" description="Lấy theo kế hoạch ngày làm, chỉ xem." columns={1}><RecordCrewReadOnly plan={workPlan} responsible={workPlan.responsible?.name} crew={planCrewOf(workPlan)} outsiders={outsiderCountOf(workPlan)} /></CollapsibleSection>
        <CollapsibleSection title="Sản phẩm thu hoạch" description="Sản phẩm của chu kỳ: số lồng và số kg ước tính." columns={1}>
          {maxCages != null && <p className={overPlan ? "text-sm font-medium text-warning" : "text-sm text-text-muted"} role={overPlan ? "status" : undefined}>{overPlan ? `${overPlan} Vẫn lưu được.` : `Kế hoạch dự kiến ${fmt(maxCages)} lồng.`}</p>}
          <HarvestProductLines lines={lines} products={products.products} loading={products.loading} error={products.error} disabled={editor.disabled} onChange={setLines} />
          <HarvestEstimateHint cages={totals.cages} typedKg={allKgTyped ? String(totals.kg) : ""} kgPerCage={data.averageKgPerCage} />
          <p className={flowStyles.harvestHint}>Mỗi lô thu hoạch chỉ có một sản phẩm{cycleProductName ? `: ${cycleProductName}, loại hàu của giống đang nuôi trong chu kỳ` : ""}. Thời điểm thu hoạch được hệ thống ghi khi lưu.</p>
        </CollapsibleSection>
        <CollapsibleSection title="Ảnh thu hoạch (không bắt buộc, tối đa 3)" defaultOpen={false} columns={1}>
          <PhotoPicker required={false} label="Ảnh chuyến thu hoạch" files={photos} onChange={value => { setPhotos(value); setPhotoError(undefined); }} onBusyChange={setPhotoBusy} error={photoError || farmingFieldError(editor.mutation.failure?.problem, "Photos")} />
        </CollapsibleSection>
      </fieldset>
      <div className={flowStyles.harvestFormFooter}>
        <Button key="discard-harvest" type="button" variant="secondary" disabled={editor.pending} onClick={() => void editor.close()}>Bỏ qua</Button>
        <Button key="save-harvest" type="submit" disabled={editor.disabled}>Lưu</Button>
      </div>
    </form>
  </EditorFrame>;
}
