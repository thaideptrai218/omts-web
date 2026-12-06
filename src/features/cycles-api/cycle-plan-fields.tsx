"use client";
import { UnitField } from "@/components/form/number-fields";
import { Field, Note, businessToday } from "@/features/operations/ui";
import styles from "@/features/farming-management/farming-management.module.css";
import { useCycleProducts } from "./cycle-product-choices";
import { MAX_TARGET_YIELD_KG, validateTargetYield } from "./cycle-plan-limits";
import { CycleProductSelect } from "./cycle-start-fields";
import type { CycleView, PlanDraft, PlanField } from "./cycle-model";

const fieldError = (text?: string) => text ? <p role="alert" className={styles.fieldError}>{text}</p> : null;

/**
 * Edit fields of "Kế hoạch": start date, planned yield and note always; the oyster kind only while no seeding was recorded (`kindLocked`), otherwise it is read only with the reason. The seed
 * comes from any ready nursery batch of that kind, so the cycle names no batch.
 */
export function CyclePlanFields({ cycle, draft, errors, kindLocked, onChange }: { cycle: CycleView; draft: PlanDraft; errors: Partial<Record<PlanField, string>>; kindLocked: boolean; onChange(key: PlanField, value: string): void }) {
  const products = useCycleProducts({ id: cycle.productId, name: cycle.productName });
  return <div className={styles.fields}>
    <div><Field label="Ngày bắt đầu *" type="date" name="startDate" max={businessToday()} value={draft.startDate} aria-invalid={!!errors.startDate} onChange={event => onChange("startDate", event.target.value)} />{fieldError(errors.startDate)}</div>
    <div><UnitField label={`Sản lượng dự kiến (kg)${draft.productId ? " *" : ""}`} unit="kg" decimals={2} min={0.01} max={MAX_TARGET_YIELD_KG} value={draft.targetYieldKg} onChange={value => onChange("targetYieldKg", value)}
      hint="Tổng sản lượng dự kiến thu về" error={errors.targetYieldKg ?? validateTargetYield(draft.targetYieldKg, false)} /></div>
    {kindLocked
      ? <div className="sm:col-span-2"><Field label="Loại hàu nuôi" readOnly value={cycle.productName ?? "Chưa xác định"} /><p className="mt-1 text-xs text-text-muted">Đã thả giống, không đổi được loại hàu của chu kỳ</p></div>
      : <div className="sm:col-span-2"><CycleProductSelect products={products.products} loading={products.loading} error={products.error} onReload={products.reload} value={draft.productId} onChange={id => onChange("productId", id)} message={errors.productId} />
        <p className="mt-1 text-xs text-text-muted">Đổi được cho tới khi có lần thả giống đầu tiên.</p></div>}
    <div className="sm:col-span-2"><Note label="Ghi chú" maxLength={1000} value={draft.note} onChange={event => onChange("note", event.target.value)} /></div>
  </div>;
}
