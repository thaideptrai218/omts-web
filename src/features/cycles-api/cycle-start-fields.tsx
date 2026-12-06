"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { UnitField } from "@/components/form/number-fields";
import { Button } from "@/components/ui/button";
import { ErrorNotice, Field, Note, Select, Skeleton, businessToday } from "@/features/operations/ui";
import type { ProductRow } from "@/features/products/contracts";
import { MAX_EXPECTED_SEED_PIECES, MAX_TARGET_YIELD_KG } from "./cycle-plan-limits";
import type { CycleStartErrors, CycleStartValues } from "./cycle-start-model";

const fieldError = (text?: string) => text ? <p role="alert" className="mt-1 text-xs text-danger">{text}</p> : null;

/** The oyster kind the raft farms, with its loading, error and "no product in use" states. Any ready nursery batch of the kind can seed the cycle later. */
export function CycleProductSelect({ products, loading, error, onReload, value, onChange, message }: { products: readonly ProductRow[]; loading: boolean; error?: string; onReload(): void; value: string; onChange(id: string): void; message?: string }) {
  if (loading) return <Skeleton />;
  if (error) return <><ErrorNotice error={error} /><Button key="reload-products" type="button" variant="secondary" className="w-auto" onClick={onReload}>Tải lại loại hàu</Button></>;
  if (!products.length) return <div role="status" className="space-y-2 rounded-control border border-border p-3 text-sm">
    <p className="font-medium">Chưa có loại hàu nào đang sử dụng</p>
    <p className="text-text-muted">Chu kỳ nuôi cần một loại hàu. Hãy tạo sản phẩm hàu trong danh mục Sản phẩm rồi quay lại.</p>
    <Link className="font-medium text-primary underline underline-offset-4" href="/sales/products">Mở Sản phẩm</Link></div>;
  return <div><Select label="Loại hàu nuôi *" required value={value} aria-invalid={!!message} onChange={event => onChange(event.target.value)}>
    <option value="">Chọn loại hàu</option>{products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</Select>{fieldError(message)}</div>;
}

/** Step 1 of the start form: raft and zone (read only), the oyster kind, the pieces of seed and the yield planned, the start date and a note. */
export function CycleStartFields({ raftCode, zoneLabel, values, errors, onValue, productSelect }: {
  raftCode: string; zoneLabel: string; values: CycleStartValues; errors: CycleStartErrors; onValue(key: keyof CycleStartValues, value: string): void;
  productSelect: ReactNode;
}) {
  return <>
    <div className="grid gap-3 sm:grid-cols-2"><Field label="Bè nuôi" value={raftCode} readOnly /><Field label="Vùng nuôi" value={zoneLabel} readOnly /></div>
    <div>{productSelect}<p className="mt-1 text-xs text-text-muted">Bè nuôi một loại hàu; mọi đợt ươm đã xong cùng loại đều thả được vào bè.</p></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><UnitField label="Số mảnh giống dự kiến" unit="mảnh" decimals={3} min={1} max={MAX_EXPECTED_SEED_PIECES} value={values.expectedSeedQuantity} onChange={value => onValue("expectedSeedQuantity", value)}
        hint="Không bắt buộc; dùng để so với số giống đã thả" error={errors.expectedSeedQuantity} /></div>
      <div><UnitField label="Sản lượng dự kiến (kg) *" unit="kg" decimals={2} min={0.01} max={MAX_TARGET_YIELD_KG} required value={values.targetYieldKg} onChange={value => onValue("targetYieldKg", value)}
        hint="Tổng sản lượng dự kiến thu về" error={errors.targetYieldKg} /></div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Field label="Ngày bắt đầu *" type="date" required max={businessToday()} value={values.startDate} aria-invalid={!!errors.startDate} onChange={event => onValue("startDate", event.target.value)} />{fieldError(errors.startDate)}</div>
    </div>
    <Note label="Ghi chú" maxLength={1000} value={values.note} onChange={event => onValue("note", event.target.value)} />
  </>;
}
