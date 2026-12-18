"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { Switch } from "@/components/ui/switch";
import { useOptionalToast } from "@/components/ui/toast-provider";
import { ErrorNotice, useMutation } from "@/features/operations/ui";
import { pushPatch, type PushCatalog } from "./push-contract";
import { notificationGroups, notificationTypeText } from "./notification-types";
import { createPersonalRepository } from "./repository";
import styles from "./account.module.css";

const selections = (catalog: PushCatalog) => Object.fromEntries(catalog.types.map((row) => [row.type, row.push]));

/**
 * Which notification types are also sent by Zalo. The inbox always keeps every notification. Types are shown by business
 * group with Vietnamese names only; a group switch turns every optional type of the group on or off, a mandatory type
 * shows a lock. Changes are saved together from the bar at the bottom.
 */
export function PushApiEditor({ initial, onClose, inline = false }: { initial: PushCatalog; onClose(): void; inline?: boolean }) {
  const repository = useMemo(() => createPersonalRepository(), []), mutation = useMutation();
  const toast = useOptionalToast();
  const [catalog, setCatalog] = useState(initial), [values, setValues] = useState(() => selections(initial));
  const [discard, setDiscard] = useState(false), [latest, setLatest] = useState<PushCatalog>();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const patch = pushPatch(catalog, values), dirty = patch.length > 0;
  const blocked = mutation.blocked || latest !== undefined;
  const disabled = blocked || mutation.pending;
  const isOn = (row: PushCatalog["types"][number]) => row.mandatory || (values[row.type] ?? row.push);
  const grouped = notificationGroups
    .map((group) => ({ ...group, rows: catalog.types.filter((row) => notificationTypeText(row.type).group === group.id) }))
    .filter((group) => group.rows.length > 0);

  function close() { if (mutation.busy()) return; if (dirty) setDiscard(true); else onClose(); }
  function toggleGroup(id: string) { setClosed((now) => { const next = new Set(now); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  async function save() {
    if (mutation.busy() || blocked || !dirty) return;
    const saved = await mutation.run(() => repository.savePush(patch));
    if (saved) { setCatalog(saved); setValues(selections(saved)); toast?.notify({ tone: "success", title: saved.notice ?? "Đã lưu tùy chọn thông báo." }); }
  }

  return <PreferenceFrame inline={inline} title={discard ? "Bỏ thay đổi thông báo?" : "Thông báo"} pending={mutation.pending} onClose={close}>
    {discard ? <div className="space-y-4"><p>Các lựa chọn chưa lưu sẽ bị bỏ.</p><div className="flex flex-wrap gap-3">
      <Button className="w-auto" onClick={() => { setValues(selections(catalog)); setDiscard(false); onClose(); }}>Bỏ thay đổi và đóng</Button>
      <Button className="w-auto" variant="secondary" onClick={() => setDiscard(false)}>Tiếp tục sửa</Button></div></div>
      : <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <ErrorNotice error={mutation.error} />
        {!catalog.types.length && <p className={styles.notice}>Chưa có loại thông báo nào dành cho tài khoản này.</p>}
        <div className={styles.typeGroups}>{grouped.map((group) => {
          const optional = group.rows.filter((row) => !row.mandatory), allOn = optional.length > 0 && optional.every(isOn);
          const open = !closed.has(group.id), listId = `notify-group-${group.id}`;
          return <section key={group.id} className={styles.typeGroup} aria-label={group.label}>
            <div className={styles.typeGroupHead}>
              <button type="button" className={styles.typeGroupToggle} aria-expanded={open} aria-controls={listId} onClick={() => toggleGroup(group.id)}>
                <InterfaceIcon name={open ? "chevron-down" : "chevron-right"} />{group.label}<span>{group.rows.filter(isOn).length}/{group.rows.length} bật</span>
              </button>
              {optional.length > 0 && <label className={styles.groupSwitch}>Bật cả nhóm
                <Switch aria-label={`Bật cả nhóm ${group.label}`} checked={allOn} disabled={disabled}
                  onChange={(event) => setValues({ ...values, ...Object.fromEntries(optional.map((row) => [row.type, event.target.checked])) })} /></label>}
            </div>
            {open && <div id={listId} className={styles.typeList}>{group.rows.map((row) => {
              const text = notificationTypeText(row.type);
              return <div key={row.type} className={styles.type}>
                <div><strong>{text.label}</strong><p>{text.when}</p></div>
                {row.mandatory
                  ? <span className={styles.typeState}><InterfaceIcon name="lock" />Luôn bật</span>
                  : <Switch aria-label={text.label} checked={isOn(row)} disabled={disabled} onChange={(event) => setValues({ ...values, [row.type]: event.target.checked })} />}
              </div>;
            })}</div>}
          </section>;
        })}</div>
        {(mutation.error || blocked) && <div className="mt-4 space-y-3 rounded-card border border-border p-4">
          <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={async () => {
            const next = await mutation.run(() => repository.notifications(), true); if (next && !Array.isArray(next)) setLatest(next);
          }}>Tải thiết lập hiện tại để đối chiếu</Button>
          {latest && <><ul className="text-sm">{latest.types.map((row) => <li key={row.type}>{notificationTypeText(row.type).label}: {row.push ? "Bật" : "Tắt"}</li>)}</ul>
            {mutation.uncertain ? <p>Chưa xác định được kết quả lượt ghi. Hãy đối chiếu và mở lại trang trước khi lưu lần nữa.</p>
              : <Button className="w-auto" variant="secondary" onClick={() => { setCatalog(latest); setValues(selections(latest)); setLatest(undefined); mutation.reviewed(); }}>Dùng thiết lập đã lưu</Button>}</>}
        </div>}
        {(dirty || mutation.pending) && <div className={styles.saveBar} role="region" aria-label="Thay đổi chưa lưu">
          <p>{patch.length} thay đổi chưa lưu.</p>
          <div><Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={() => setValues(selections(catalog))}>Hủy thay đổi</Button>
            <Button type="submit" className="w-auto" disabled={!dirty || blocked} isPending={mutation.pending}>Lưu thay đổi</Button></div>
        </div>}
      </form>}
  </PreferenceFrame>;
}

function PreferenceFrame({ inline, title, pending, onClose, children }: { inline: boolean; title: string; pending: boolean; onClose(): void; children: ReactNode }) {
  if (inline) return <section aria-label={title}>
    <header className={styles.head}><div><h1>{title}</h1><p>Hộp thư luôn nhận mọi thông báo. Bật để nhận thêm qua Zalo.</p></div></header>
    {children}
  </section>;
  return <Dialog open size="lg" title={title} dismissible={!pending} onOpenChange={open => { if (!open) onClose(); }}>{children}</Dialog>;
}
