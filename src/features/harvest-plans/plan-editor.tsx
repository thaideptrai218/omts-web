"use client";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DatePickerField } from "@/components/ui/management-screen/date-picker-field";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { SelectBox } from "@/components/ui/select-box";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { EditorFrame, SideRow, nowLocal, viDateTime, vnLocal } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import type { SendFailure } from "@/features/work-day-plans/plan-draft";
import { fromLocalValue } from "@/features/work-day-plans/plan-model";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import workStyles from "@/features/work-day-plans/work-day-plans.module.css";
import { PLAN, type EligibleRaft, type PlanDraft, type PlanView } from "./contracts";
import { usePlanAccess, type PlanAccess } from "./plan-access";
import { crewOf, crewProblem, lineStaffing, notLockedText, type CrewDrafts } from "./plan-crew-model";
import { sendCrews, type CrewProgress } from "./plan-crew-send";
import { confirmHarvestPlan, confirmWarnings } from "./plan-confirm-flow";
import { PlanCrewStep, type CrewEntry } from "./plan-crew-step";
import { PLANS_PATH, planHref, planStatusLabel } from "./plan-labels";
import { blankFormLine, buildPlanBody, coverage, formLineOf, formOf, ordersStepProblem, plannedCages, raftsStepProblem, shortageText, type FormLine, type PlanForm } from "./plan-logic";
import { useOrderNeeds } from "./plan-order-needs";
import { PlanOrderPicker } from "./plan-order-picker";
import { PlanRaftStep } from "./plan-raft-step";
import { PlanReviewStep, type ReviewEntry } from "./plan-review-step";
import { errorText, planRepository, problemText } from "./repository";
import styles from "./plans.module.css";
import { useLineResponsibles } from "./use-line-responsibles";

type Start = { plan?: PlanView; copy?: PlanView; drafts: PlanDraft[] };

const steps = ["Đơn & thời gian", "Bè & sản lượng", "Nhân công", "Xem lại"] as const;
const LAST = steps.length - 1;

/**
 * Create a harvest plan, or change one that is not finished (Owner), in four steps like a work-day plan: Đơn & thời gian, Bè & sản lượng, Nhân công and Xem lại. `orderIds` (at most one) starts a new plan for that order:
 * it is linked and its pickup time is the planned time. A plan needs exactly one order and at least one raft. Nothing is saved until the last step: "Lưu nháp" saves the plan and then sends the people of
 * each raft to its work-day plan; "Chốt kế hoạch" does the same and confirms the plan, and is open only when every raft is "Đủ người". If a call fails after the plan is saved the page stays on it, lists what failed
 * and "Thử lại" sends only what is left, never a second plan. A plan already given out only lets the lines without a lot change.
 */
export function PlanEditorPage({ id, copyFrom, orderIds = [], plannedOn, startRaftId }: { id?: string; copyFrom?: string; orderIds?: readonly string[]; /** A new plan starts on this day (yyyy-MM-dd) when no order sets the time. */ plannedOn?: string; /** A new plan starts with this raft as its first line (when the raft can be harvested). */ startRaftId?: string }) {
  const access = usePlanAccess(), orderKey = orderIds.join(",");
  const remote = useRemote<Start>(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<Start>> => {
    if (id || copyFrom) {
      const result = await planRepository.detail((id ?? copyFrom)!, signal);
      return result.status === "success" ? { status: "success", data: id ? { plan: result.data, drafts: [] } : { copy: result.data, drafts: [] } } : result;
    }
    const drafts: PlanDraft[] = [];
    for (const orderId of orderKey ? orderKey.split(",") : []) {
      const result = await planRepository.orderDraft(orderId, signal);
      if (result.status !== "success") return result;
      drafts.push(result.data);
    }
    return { status: "success", data: { drafts } };
  }, [id, copyFrom, orderKey]));
  const rafts = useRemote<EligibleRaft[]>(useCallback((signal: AbortSignal) => planRepository.eligibleRafts(undefined, signal), []));
  if (!(id ? access.edit : access.create)) return <ListStateMessage>Bạn không có quyền lập hoặc sửa kế hoạch thu hoạch.</ListStateMessage>;
  if (remote.loading || rafts.loading) return <Skeleton />;
  const failure = remote.error ?? rafts.error;
  if (failure || !remote.data || !rafts.data) return <ListStateMessage error={failure ?? "Không tải được dữ liệu."} onRetry={() => { remote.reload(); rafts.reload(); }} retryLabel="Tải lại" />;
  const { plan } = remote.data;
  if (plan && (!plan.allowedActions.includes("Edit") || plan.statusId === PLAN.completed || plan.statusId === PLAN.cancelled)) return <ListStateMessage>Kế hoạch {plan.code} ở trạng thái {planStatusLabel[plan.statusId]} nên không sửa được.</ListStateMessage>;
  return <Editor access={access} start={remote.data} eligible={rafts.data} plannedOn={plannedOn} startRaftId={startRaftId} />;
}

function initialForm(start: Start, plannedOn?: string, startRaft?: EligibleRaft): PlanForm {
  if (start.plan) return formOf(start.plan, vnLocal(start.plan.plannedAt));
  // A copy keeps the rafts and the people each needs; the code, the orders, the time, the person in charge and everything done on the original start over.
  if (start.copy) return { ...formOf(start.copy, nowLocal()), code: "", orderIds: [], rowVersion: undefined, lines: start.copy.lines.map((line) => ({ ...formLineOf(line, false), id: undefined, responsibleId: "" })) };
  const first = start.drafts[0];
  // A day asked for (from the work-day plan form) keeps the clock of now when it is today, else starts at 07:00.
  const onDay = plannedOn ? (plannedOn === nowLocal().slice(0, 10) ? nowLocal() : `${plannedOn}T07:00`) : nowLocal();
  return { code: "", plannedAt: first?.plannedAt ? vnLocal(first.plannedAt) : onDay, note: "", orderIds: start.drafts.map((draft) => draft.salesOrder.id), lines: startRaft ? [{ ...blankFormLine(startRaft.zone.id), raftId: startRaft.raftId }] : [] };
}

function Editor({ access, start, eligible, plannedOn, startRaftId }: { access: PlanAccess; start: Start; eligible: EligibleRaft[]; plannedOn?: string; startRaftId?: string }) {
  const router = useRouter(), { notify } = useToast(), confirmation = useActionDialog(), plan = start.plan, rights = usePlanRights();
  const [form, setForm] = useState<PlanForm>(() => initialForm(start, plannedOn, startRaftId ? eligible.find((raft) => raft.raftId === startRaftId) : undefined));
  const [crews, setCrews] = useState<CrewDrafts>(new Map());
  const [step, setStep] = useState(0), [problem, setProblem] = useState<string>(), [pending, setPending] = useState(false);
  const [saved, setSaved] = useState<PlanView>(), [failures, setFailures] = useState<readonly SendFailure[]>([]), [wantConfirm, setWantConfirm] = useState(false);
  const progress = useRef<CrewProgress>(new Map());
  const givenOut = !!plan && plan.statusId !== PLAN.draft, locked = !!saved;

  /** The rafts that can be chosen, with the rafts of the lines already on the plan (they may have stopped being eligible, e.g. their lot is recorded). */
  const catalog = useMemo(() => {
    const byId = new Map(eligible.map((raft) => [raft.raftId, raft]));
    for (const line of plan?.lines ?? []) if (!byId.has(line.raftId)) byId.set(line.raftId, { raftId: line.raftId, raftCode: line.raftCode, zone: line.zone, product: line.expectedProduct ?? null, lanes: line.lanes.map((lane) => ({ laneId: lane.laneId, laneNumber: lane.laneNumber, state: "InAnotherPlan" as const, planCode: plan?.code })) });
    return [...byId.values()];
  }, [eligible, plan]);
  const raftOf = (raftId: string) => catalog.find((raft) => raft.raftId === raftId);
  const orders = useOrderNeeds(form.orderIds);
  const rows = useMemo(() => coverage(orders.needs, plannedCages(form.lines, (raftId) => catalog.find((raft) => raft.raftId === raftId)?.product?.id)), [orders.needs, form.lines, catalog]);
  /**
   * With orders linked, a raft farming a product the orders still need can be chosen and the others stay listed, disabled with the reason, so the Owner sees why a raft does not fit instead of it vanishing. While
   * the orders load, when they cannot be read or when they need nothing, no raft is blocked.
   */
  const linked = form.orderIds.length > 0 && !orders.error && !orders.loading, wanted = useMemo(() => new Set(rows.map((row) => row.productId)), [rows]);
  const restrict = linked && wanted.size > 0;
  const responsibles = useLineResponsibles(form.lines.map((line) => line.zoneId));
  // Who may be in charge of the order: an Owner or a Zone Manager of a zone of the rafts (the API checks it again).
  const inCharge = [...new Map(form.lines.flatMap((line) => responsibles.ofZone(line.zoneId)).map((person) => [person.accountId, person])).values()];
  const plannedDate = form.plannedAt.slice(0, 10);

  const existingOf = (line: FormLine) => line.id ? plan?.lines.find((item) => item.id === line.id)?.workPlan ?? undefined : undefined;
  const labelOf = (line: FormLine) => { const raft = raftOf(line.raftId); return raft ? `${raft.zone.code} · ${raft.raftCode}` : "Bè chưa chọn"; };
  const entries: CrewEntry[] = form.lines.filter((line) => line.raftId).map((line) => ({ line, label: labelOf(line), zoneId: line.zoneId, existing: existingOf(line) }));
  const staffed = entries.map((entry) => ({ ...entry, staffing: lineStaffing(entry.line, entry.existing, crewOf(crews, entry.line.key)) }));
  // A KHT is confirmed only once the work-day plan of every raft is locked ("Chốt lịch"): "Chốt kế hoạch" confirms the plan and locks the rafts in one call; a raft short of people is asked about, never a silent block.
  const notLocked = notLockedText(staffed.map((entry) => ({ label: raftOf(entry.line.raftId)?.raftCode ?? entry.label, existing: entry.existing })));
  // The problem of each step, so a step is open once every step before it is fine.
  const problems = [ordersStepProblem(form), raftsStepProblem(form), crewProblem(entries, crews), undefined];
  const firstBad = problems.findIndex((item) => item !== undefined), reachable = firstBad < 0 ? LAST : firstBad;
  const go = (target: number) => { setProblem(undefined); setStep(target); };
  const next = () => { if (problems[step]) setProblem(problems[step]); else go(step + 1); };

  const patch = (change: Partial<PlanForm>) => { setForm((current) => ({ ...current, ...change })); setProblem(undefined); };
  const patchLine = (key: string, change: Partial<FormLine>) => setForm((current) => ({ ...current, lines: current.lines.map((line) => line.key === key ? { ...line, ...change } : line) }));
  /** A new raft's cages start from what the orders still lack of its product after the other lines (the user can overwrite it); its people start over with it, and the person in charge when its zone changes. */
  function pickRaft(line: FormLine, raftId: string) {
    const raft = raftOf(raftId), product = raft?.product?.id;
    const lacking = product ? coverage(orders.needs, plannedCages(form.lines, (id) => raftOf(id)?.product?.id, line.key)).find((row) => row.productId === product)?.cagesShort : 0;
    patchLine(line.key, { raftId, zoneId: raft?.zone.id ?? "", ...(raft && raft.zone.id !== line.zoneId ? { responsibleId: "" } : {}), ...(lacking ? { cages: String(lacking) } : {}) });
    setCrews((current) => { const kept = new Map(current); kept.delete(line.key); return kept; });
    setProblem(undefined);
  }
  const removeLine = (key: string) => { patch({ lines: form.lines.filter((line) => line.key !== key) }); setCrews((current) => { const kept = new Map(current); kept.delete(key); return kept; }); };

  async function submit(confirm: boolean): Promise<void> {
    if (pending) return;
    const bad = problems.findIndex((item) => item !== undefined);
    if (bad >= 0) { setStep(bad); setProblem(problems[bad]); return; }
    if (!saved) {
      const lacking = shortageText(rows);
      if (lacking && !(await confirmation.confirm(`KHT còn thiếu ${lacking} so với đơn đặt hàng. Vẫn ${confirm ? "lưu và chốt" : "lưu"}?`))) return;
    }
    setPending(true); setProblem(undefined); setFailures([]); setWantConfirm(confirm);
    let current = saved;
    if (!current) {
      const body = buildPlanBody(form);
      const result = plan ? await planRepository.update(plan.id, body) : await planRepository.create(body);
      if (result.status !== "success") { setPending(false); setProblem(problemText(result)); return; }
      current = result.data;
      setSaved(current);
    }
    const written = current;
    const failed = await sendCrews(form.lines.map((line) => ({ key: line.key, label: raftOf(line.raftId)?.raftCode ?? labelOf(line), workPlanId: written.lines.find((item) => item.raftId === line.raftId)?.workPlan?.id, draft: crewOf(crews, line.key) })), progress.current, confirmation.confirm);
    setFailures(failed);
    if (failed.length) { setPending(false); return; }
    let warnings: string[] = [];
    if (confirm) {
      // The plan is saved by now: one call confirms it and locks the rafts; a raft short of people comes back as a question and the call is sent again.
      const confirmed = await confirmHarvestPlan(written.id, undefined, confirmation.confirm);
      if (confirmed === "declined") { setPending(false); notify({ tone: "warning", title: `Đã lưu ${written.code} nhưng chưa chốt kế hoạch.` }); router.push(planHref(written.code)); return; }
      if (confirmed.status !== "success") {
        setPending(false);
        notify({ tone: "danger", title: `Đã lưu ${written.code} nhưng chưa chốt được: ${errorText(confirmed) ?? "không rõ lỗi"}` });
        router.push(planHref(written.code));
        return;
      }
      warnings = confirmWarnings(confirmed.data);
    }
    setPending(false);
    notify({ tone: warnings.length ? "warning" : "success", title: confirm ? `Đã lưu và chốt kế hoạch ${written.code}.` : `Đã lưu kế hoạch thu hoạch ${written.code}.`, ...(warnings.length ? { description: warnings.join(" ") } : {}) });
    router.push(planHref(written.code));
  }

  const title = plan ? `Sửa kế hoạch thu hoạch ${plan.code}` : "Lập kế hoạch thu hoạch";
  const sourceNote = start.copy ? `Sao chép từ kế hoạch ${start.copy.code}; kiểm tra lại thời gian và bè.` : !plan && start.drafts.length ? `Lập từ đơn đặt hàng ${start.drafts.map((draft) => draft.salesOrder.code).join(", ")}: chọn các bè thu hoạch.` : undefined;
  const known = [...(plan?.orders ?? []), ...start.drafts.map((draft) => draft.salesOrder)];
  const orderCodes = form.orderIds.map((orderId) => orders.byOrder?.get(orderId)?.code ?? known.find((order) => order.id === orderId)?.code ?? orderId);
  const review: ReviewEntry[] = staffed.map(({ line, label, existing, staffing }) => ({
    line, label, raft: raftOf(line.raftId), staffing,
    responsible: line.responsibleId ? responsibles.ofZone(line.zoneId).find((person) => person.accountId === line.responsibleId)?.name ?? existing?.responsible?.name ?? "Người đã chọn" : existing?.responsible?.name ?? "Mặc định",
  }));

  return <><EditorFrame title={title} backHref={PLANS_PATH} source={sourceNote}>
    <div className={styles.stepPage}>
      <div className={workStyles.stepHead}>
        <ol className={workStyles.steps} aria-label="Các bước lập kế hoạch thu hoạch">
          {steps.map((name, index) => <li key={name}><button type="button" className={workStyles.step} aria-current={index === step ? "step" : undefined} data-done={index < step || undefined}
            disabled={locked ? index !== LAST : index > reachable} onClick={() => go(index)}><b>{index < step ? <InterfaceIcon name="check" className="size-3.5" /> : index + 1}</b>{name}</button></li>)}
        </ol>
      </div>
      <ErrorNotice error={problem} />
      <fieldset disabled={pending || locked} className={styles.stepBody}>
        {step === 0 && <div className={styles.stepGrid}>
          <section className={styles.stepCard} aria-label="Thông tin kế hoạch">
            <h3>Thời gian</h3>
            <SideRow label="Mã kế hoạch"><input aria-label="Mã kế hoạch" maxLength={30} placeholder="Mã tự động" title="Để trống để hệ thống tự cấp mã" value={form.code} disabled={givenOut} onChange={(event) => patch({ code: event.target.value.replace(/\s/g, "") })} /></SideRow>
            <SideRow label="Thời gian dự kiến *"><DatePickerField label="Thời gian dự kiến" withTime value={form.plannedAt} onChange={(plannedAt) => patch({ plannedAt })} /></SideRow>
            <SideRow label="Trạng thái">{planStatusLabel[plan?.statusId ?? PLAN.draft]}</SideRow>
            {plan?.assignedAt && <SideRow label="Chốt lúc">{viDateTime(plan.assignedAt)}</SideRow>}
            <textarea className={purchaseStyles.sideNote} aria-label="Ghi chú" placeholder="Ghi chú" maxLength={1000} value={form.note} onChange={(event) => patch({ note: event.target.value })} />
          </section>
          <section className={styles.stepCard} aria-label="Đơn đặt hàng">
            <PlanOrderPicker ownPlanId={plan?.id} value={form.orderIds} known={known} details={orders.byOrder} detailsLoading={orders.loading} disabled={pending} locked={!!plan?.lines.some((line) => line.lot)}
              onToggle={(orderId, picked) => patch({ orderIds: picked ? [orderId] : form.orderIds.filter((value) => value !== orderId) })} />
          </section>
        </div>}
        {step === 1 && <section className={styles.stepCard} aria-label="Người phụ trách đơn">
          <SideRow label="Người phụ trách đơn"><SelectBox aria-label="Người phụ trách đơn" value={form.responsibleId ?? ""} disabled={pending} onChange={(event) => patch({ responsibleId: event.target.value })}>
            <option value="">{plan ? plan.responsible?.name ?? "Giữ người đang phụ trách" : "Người lập kế hoạch"}</option>
            {inCharge.filter((person) => person.accountId !== plan?.responsible?.id).map((person) => <option key={person.accountId} value={person.accountId}>{person.name}</option>)}</SelectBox></SideRow>
          <p className={styles.muted}>Người phụ trách bấm «Đã đủ lồng» khi thu đủ số lồng của đơn. Bè mới để «Mặc định» thì theo người này nếu người đó phụ trách được vùng của bè.</p>
        </section>}
        {step === 1 && <PlanRaftStep lines={form.lines} catalog={catalog} restrict={restrict} wanted={wanted} plannedDate={plannedDate} disabled={pending}
          coverage={{ rows, loading: orders.loading, error: orders.error, reload: orders.reload, linked: form.orderIds.length > 0 }}
          responsiblesOf={(zoneId) => responsibles.ofZone(zoneId)} responsibleNameOf={(line) => existingOf(line)?.responsible?.name}
          onPickRaft={pickRaft} onPatchLine={patchLine} onAddLine={() => patch({ lines: [...form.lines, blankFormLine()] })} onRemoveLine={removeLine} />}
        {step === 2 && <PlanCrewStep entries={entries} crews={crews} plannedDate={plannedDate} startsAt={fromLocalValue(form.plannedAt)} rights={rights} disabled={pending}
          onCrew={(key, change) => setCrews((current) => new Map(current).set(key, change(crewOf(current, key))))} />}
        {step === 3 && <PlanReviewStep form={form} orderCodes={orderCodes} entries={review} crews={crews} coverage={rows} notLocked={givenOut ? undefined : notLocked} saved={saved} failures={failures} />}
      </fieldset>
      {!access.owner && <p className={styles.muted}>Chỉ Chủ hợp tác xã lập và chốt kế hoạch thu hoạch.</p>}
      <footer className={styles.stepFoot}>
        <Button className="w-auto" variant="secondary" disabled={pending} onClick={() => router.push(saved ? planHref(saved.code) : plan ? planHref(plan.code) : PLANS_PATH)}>{locked ? "Đóng" : "Bỏ qua"}</Button>
        <div className={styles.stepActions}>
          {locked && saved && <Button className="w-auto" variant="secondary" disabled={pending} onClick={() => router.push(planHref(saved.code))}>Mở kế hoạch để xử lý</Button>}
          {!locked && step > 0 && <Button className="w-auto" variant="secondary" disabled={pending} onClick={() => go(step - 1)}>Quay lại</Button>}
          {!locked && step < LAST && <Button className="w-auto" disabled={pending} onClick={next}>Tiếp tục</Button>}
          {step === LAST && locked && <Button className="w-auto" isPending={pending} onClick={() => void submit(wantConfirm)}>Thử lại</Button>}
          {step === LAST && !locked && (givenOut
            ? <Button className="w-auto" isPending={pending} onClick={() => void submit(false)}>Lưu</Button>
            : <>
              <Button className="w-auto" variant="secondary" disabled={pending} onClick={() => void submit(false)}>Lưu nháp</Button>
              <Button className="w-auto" isPending={pending} disabled={pending} onClick={() => void submit(true)}>Chốt kế hoạch</Button>
            </>)}
        </div>
      </footer>
    </div>
  </EditorFrame>{confirmation.dialog}</>;
}

