"use client";
import { SelectBox } from "@/components/ui/select-box";
import { fmt } from "@/features/purchase-documents/document-parts";
import styles from "./cage-grid.module.css";

/** One choice of the picker: a weighing sheet of the lot, or the sheet for cages of no order that does not exist yet (it is made by the first cage weighed into it). */
export type PickerItem = { id: string; name: string; code?: string; cages: number; kg: number };
/** More sheets than this are chosen from a list instead of pills. */
export const MAX_PILLS = 5;

/** The label of a sheet in a list: the customer first, then the cages and kg. */
export const itemText = (item: PickerItem) => `${item.name} · ${fmt(item.cages)} lồng · ${fmt(item.kg)} kg`;

/**
 * Which sheet of the lot is being weighed. People are named, not coded: each pill says the customer, then the cages and kg of the sheet, and only then the sheet code in small text. Up to 5 sheets are pills;
 * more are a searchable list. The last choice is "Chưa gắn đơn", for cages that belong to no order yet.
 */
export function SheetPicker({ items, value, onChange }: { items: readonly PickerItem[]; value: string; onChange(id: string): void }) {
  if (items.length > MAX_PILLS) {
    return <SelectBox aria-label="Phiếu cân" searchable className={`omts-control h-[34px] ${styles.pickerSelect}`} value={value} onChange={(event) => onChange(event.target.value)}>
      {items.map((item) => <option key={item.id} value={item.id}>{itemText(item)}{item.code ? ` (${item.code})` : ""}</option>)}
    </SelectBox>;
  }
  return <fieldset className={styles.pills} aria-label="Phiếu cân của lô">
    {items.map((item) => <label key={item.id} className={styles.pill}>
      <input type="radio" className="sr-only" name="weighing-sheet" checked={item.id === value} onChange={() => onChange(item.id)} />
      <b title={item.name}>{item.name}</b>
      <span>{fmt(item.cages)} lồng · {fmt(item.kg)} kg</span>
      {item.code && <small>{item.code}</small>}
    </label>)}
  </fieldset>;
}
