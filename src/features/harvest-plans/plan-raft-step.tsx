"use client";
import Link from "next/link";
import { UnitInput } from "@/components/form/unit-input";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { SelectBox } from "@/components/ui/select-box";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import type { EligibleRaft } from "./contracts";
import { PlanCoverage } from "./plan-coverage";
import { peopleCount, type CoverageRow, type FormLine } from "./plan-logic";
import { earlyHarvestWarning } from "./plan-maturity";
import styles from "./plans.module.css";
import type { Responsible } from "./use-line-responsibles";
import { WarningMark } from "./warning-mark";

/** Why a raft cannot be picked now, or undefined when it can: with orders linked, only a raft that farms a product the orders still need. */
export const raftBlockReason = (raft: EligibleRaft, restrict: boolean, wanted: ReadonlySet<string>) =>
  restrict && !(raft.product && wanted.has(raft.product.id)) ? "không nuôi sản phẩm của đơn" : undefined;

type Props = {
  lines: readonly FormLine[]; catalog: readonly EligibleRaft[]; restrict: boolean; wanted: ReadonlySet<string>; plannedDate: string; disabled: boolean;
  coverage: { rows: readonly CoverageRow[]; loading: boolean; error?: string; reload(): void; linked: boolean };
  responsiblesOf(zoneId: string): readonly Responsible[]; responsibleNameOf(line: FormLine): string | undefined;
  onPickRaft(line: FormLine, raftId: string): void; onPatchLine(key: string, change: Partial<FormLine>): void; onAddLine(): void; onRemoveLine(key: string): void;
};

/**
 * "Bè & sản lượng": one row of one height for each raft (Vùng · Bè, Sản phẩm, Lồng dự kiến, Người cần, Phụ trách) and, above them, what the orders need against what the rafts expect, live. With orders linked a
 * raft that does not farm a product they need stays listed but cannot be chosen, with its reason in the list. A warning (the oysters are not ready yet, no product) is a ⚠ in the last column, its sentence in the tooltip.
 */
export function PlanRaftStep({ lines, catalog, restrict, wanted, plannedDate, disabled, coverage, responsiblesOf, responsibleNameOf, onPickRaft, onPatchLine, onAddLine, onRemoveLine }: Props) {
  const raftOf = (raftId: string) => catalog.find((raft) => raft.raftId === raftId);
  return <div className={styles.stepStack}>
    {coverage.linked && <section className={styles.stepCard} aria-label="Sản lượng so với đơn đặt hàng">
      <h3>Sản lượng so với đơn đặt hàng</h3>
      <PlanCoverage rows={coverage.rows} loading={coverage.loading} error={coverage.error} onRetry={coverage.reload} />
    </section>}
    <div className={`${purchaseStyles.linesPanel} ${styles.raftPanel}`}>
      <table className={purchaseStyles.lines}><thead><tr>
        <th className={purchaseStyles.narrow} /><th className={styles.raftCol}>Vùng · Bè</th><th>Sản phẩm</th><th className={`${purchaseStyles.num} ${styles.numCol}`}>Lồng dự kiến</th><th className={`${purchaseStyles.num} ${styles.numCol}`}>Người cần</th><th className={styles.respCol}>Phụ trách</th><th className={purchaseStyles.narrow} aria-label="Cảnh báo" />
      </tr></thead><tbody>{lines.map((line, index) => {
        const position = index + 1, off = line.locked || disabled, raft = raftOf(line.raftId);
        const taken = new Set(lines.filter((other) => other.key !== line.key).map((other) => other.raftId));
        const options = catalog.filter((item) => !taken.has(item.raftId)).sort((a, b) => Number(!!raftBlockReason(a, restrict, wanted)) - Number(!!raftBlockReason(b, restrict, wanted)) || a.zone.code.localeCompare(b.zone.code, "vi", { numeric: true }) || a.raftCode.localeCompare(b.raftCode, "vi", { numeric: true }));
        const managers = responsiblesOf(line.zoneId), known = managers.some((person) => person.accountId === line.responsibleId), keptName = responsibleNameOf(line);
        const warnings = [
          ...(raft && !raft.product ? [`Bè ${raft.raftCode} chưa có sản phẩm.`] : []),
          ...(raft && restrict && raftBlockReason(raft, restrict, wanted) ? [`Bè ${raft.raftCode} không nuôi sản phẩm của đơn.`] : []),
          ...(raft ? [earlyHarvestWarning(raft, plannedDate)].filter((text): text is string => !!text) : []),
          ...(line.locked ? ["Đã có lô thu hoạch nên dòng này không đổi được."] : []),
        ];
        return <tr key={line.key}>
          <td className={purchaseStyles.narrow}><button type="button" className={purchaseStyles.remove} aria-label={`Bỏ dòng ${position}`} title="Bỏ dòng" disabled={off} onClick={() => onRemoveLine(line.key)}><InterfaceIcon name="trash" /></button></td>
          <td><SelectBox aria-label={`Bè dòng ${position}`} className={purchaseStyles.cellSelect} value={line.raftId} disabled={off} onChange={(event) => onPickRaft(line, event.target.value)}>
            <option value="">{catalog.length ? (restrict ? "Chọn bè đang nuôi đúng loại khách đặt" : "Chọn bè") : "Chưa có bè nào đang nuôi để thu"}</option>
            {options.map((item) => { const reason = raftBlockReason(item, restrict, wanted); return <option key={item.raftId} value={item.raftId} disabled={!!reason && item.raftId !== line.raftId}>{item.zone.code} · {item.raftCode} · {item.product?.name ?? "chưa có sản phẩm"}{reason ? ` — ${reason}` : ""}</option>; })}</SelectBox></td>
          <td className={styles.oneLine}>{raft?.product ? raft.product.name : <span className={styles.muted}>{raft ? "Chưa có sản phẩm" : "—"}</span>}</td>
          <td className={purchaseStyles.num}><UnitInput label={`lồng dự kiến dòng ${position}`} unit="lồng" decimals={2} step={0.5} min={0.01} max={100000} disabled={off} value={line.cages.trim() === "" ? null : Number(line.cages.replace(",", "."))}
            onChange={(value) => onPatchLine(line.key, { cages: value === null ? "" : String(value) })} /></td>
          <td className={purchaseStyles.num}><UnitInput label={`người cần dòng ${position}`} unit="người" decimals={0} step={1} min={1} max={500} disabled={disabled} invalid={!peopleCount(line.people)} value={line.people.trim() === "" ? null : Number(line.people)}
            onChange={(value) => onPatchLine(line.key, { people: value === null ? "" : String(value) })} /></td>
          <td><SelectBox aria-label={`Phụ trách dòng ${position}`} className={purchaseStyles.cellSelect} value={line.responsibleId} disabled={disabled} onChange={(event) => onPatchLine(line.key, { responsibleId: event.target.value })}>
            <option value="">Mặc định</option>
            {line.responsibleId && !known && <option value={line.responsibleId}>{keptName ?? "Người đang phụ trách"}</option>}
            {managers.map((person) => <option key={person.accountId} value={person.accountId}>{person.name}</option>)}</SelectBox></td>
          <td className={purchaseStyles.narrow}><WarningMark warnings={warnings} /></td>
        </tr>;
      })}</tbody></table>
      {!lines.length && <div className={purchaseStyles.emptyLines}><InterfaceIcon name="raft" /><strong>Chưa có dòng nào</strong><span>Bấm Thêm bè để chọn bè thu hoạch.</span></div>}
    </div>
    {/* Only a raft with an open farming cycle has oysters to harvest; say so instead of an empty list. */}
    {!catalog.length && <p role="status" className={styles.noRafts}><InterfaceIcon name="raft" className="size-4" />Chưa có bè nào đang nuôi hàu nên chưa có bè để thu. Hãy mở chu kỳ nuôi (thả giống) cho bè ở <Link href="/farming/rafts">Bè nuôi</Link> trước, rồi quay lại lập kế hoạch.</p>}
    <div><Button className="w-auto" variant="secondary" disabled={disabled} onClick={onAddLine}><InterfaceIcon name="add" className="mr-1 size-4" />Thêm bè</Button></div>
  </div>;
}
