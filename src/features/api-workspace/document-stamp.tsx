"use client";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DatePickerField } from "@/components/ui/management-screen/date-picker-field";
import { PersonPicker, type PersonOption } from "@/components/ui/management-screen/person-picker";
import { useApiWorkspace } from "./api-workspace-shell";
import styles from "./document-stamp.module.css";

/**
 * Who made a document and when it is dated is chosen by the Cooperative Owner only. Any other account (Accountant, Zone Manager, staff with the right to create or edit) is the person
 * of what it saves and the time is the server's now (new document) or the saved time (edit): both show as plain text and are not sent. The backend ignores them from anyone but the Owner.
 */
export function useStampActor() {
  const { identity } = useApiWorkspace();
  return { mayChoose: identity.subjectType === "CooperativeOwner", accountId: identity.accountId, name: identity.username };
}
export const useMayChooseStamp = () => useStampActor().mayChoose;

/** `2026-11-30T14:05` (the wall time of the picker) as `30/11/2026 14:05`. */
export const stampText = (local: string) => local.replace(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}).*$/, "$3/$2/$1 $4");

/** The person of a document: the Owner's picker, or the fixed name (the signed-in account on a new document, the saved person on an edit) for everyone else. */
export function StampPerson({ mayChoose, label, name, people, value, placeholder, disabled, onChange }: { mayChoose: boolean; label: string; name: string; people: readonly PersonOption[]; value: string; placeholder?: string; disabled?: boolean; onChange(id: string): void }) {
  if (mayChoose) return <PersonPicker label={label} people={people} value={value} placeholder={placeholder} disabled={disabled} onChange={onChange} />;
  return <div className={styles.person} title={`${label}: ${name}, không đổi được`}><InterfaceIcon name="user" /><span>{name}</span></div>;
}

/** The date-time of a document: the Owner's picker, or plain text of the time it will carry. */
export function StampTime({ mayChoose, label, value, max, disabled, onChange }: { mayChoose: boolean; label: string; value: string; max?: string; disabled?: boolean; onChange(value: string): void }) {
  if (mayChoose) return <DatePickerField label={label} withTime value={value} max={max} disabled={disabled} onChange={onChange} />;
  return <span className={styles.time} title={`${label}: hệ thống ghi, không sửa được`}>{stampText(value)}</span>;
}
