"use client";
import Link from "next/link";
import { lotStatusText, lotsHref } from "@/features/harvest-lots/lot-labels";
import { shortLotLabel } from "@/features/sales-invoice-editor/invoice-editor-logic";
import lotStyles from "@/features/sales-invoice-editor/invoice-lines.module.css";
import { fmt } from "@/features/purchase-documents/document-parts";
import pos from "@/features/sales-pos/pos.module.css";
import { outcomes, type Outcome } from "./return-contracts";
import { outcomeLabel } from "./return-labels";
import type { ReturnGroup } from "./return-logic";
import s from "./return-lines.module.css";

type Props = { groups: readonly ReturnGroup[]; zoneCode?: string; choices: Readonly<Record<string, Outcome>>; disabled?: boolean; onChoose(lineId: string, outcome: Outcome): void };

/**
 * The goods of the invoice as the cards of the invoice editor, read-only: one card per product with its quantity locked to the invoice ("44/44 lồng", the whole invoice comes back), the lots the goods were
 * sold from as chips, and for each lot line the decision of the Owner after looking at the oysters: put back for sale, or thrown away.
 */
export function ReturnLines({ groups, zoneCode, choices, disabled, onChoose }: Props) {
  return <>{groups.map((group, order) => <div key={group.key} className={pos.card} role="group" aria-label={`Dòng ${order + 1}: ${group.productName}`}>
    <span className={pos.index}>{order + 1}</span>
    <span className={pos.name}><span className={pos.title}><strong>{group.productName}</strong></span></span>
    <span className={pos.unit}>{group.unitName}</span>
    <span className={pos.qty}><span className={s.locked} title="Trả toàn bộ hóa đơn: số lượng khóa theo hóa đơn">{fmt(group.quantity)}/{fmt(group.quantity)} {group.unitName} <span aria-hidden="true">🔒</span><span className="sr-only"> (khóa theo hóa đơn)</span></span></span>
    <span className={pos.price}><span className={s.price}>{fmt(group.unitPrice)}</span></span>
    <span className={pos.amount}>{fmt(group.amount)}</span>
    <div className={`${pos.detail} ${s.lots}`}>{group.lines.map((line) => <div key={line.id} className={s.lotLine}>
      <span className={`${lotStyles.chip} ${s.chip}`}>{shortLotLabel(line.lotCode, zoneCode)} · {fmt(line.kg)} kg</span>
      <Link className={s.lotLink} href={lotsHref(line.lotCode)} target="_blank">{line.lotCode}</Link><span className={s.status}>{lotStatusText(line.lotStatusId, line.lotStatus ?? undefined)}</span>
      <div className={s.outcome} role="radiogroup" aria-label={`Xử lý lô ${line.lotCode}`}>{outcomes.map((outcome) => <label key={outcome}>
        <input type="radio" name={`outcome-${line.id}`} checked={choices[line.id] === outcome} disabled={disabled} onChange={() => onChoose(line.id, outcome)} />{outcomeLabel[outcome]}</label>)}</div>
    </div>)}</div>
  </div>)}</>;
}
