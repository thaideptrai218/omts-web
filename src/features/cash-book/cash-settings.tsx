"use client";
import { SelectBox } from "@/components/ui/select-box";
import { useToast } from "@/components/ui/toast-provider";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage, managementStyles } from "@/components/ui/management-screen/management-table";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { formatMessage } from "@/shared/messages/message-catalog";
import { errorText } from "@/features/purchase-documents/document-parts";
import type { CashAccount, CashDirection, VoucherType } from "./contracts";
import { Field, TypeDialog } from "./cash-pickers";
import { categoryLabel, listAccounts, listBanks, listTypes, removeAccount, saveAccount, type AccountInput } from "./repository";
import { useCashAccess } from "./voucher-dialog";
import styles from "./cash-book.module.css";

type Tab = "Bank" | "EWallet" | "types";
/** A bank account number as the VietQR bank list takes it: 1 to 19 letters or digits. */
const bankAccountNumberPattern = /^[A-Za-z0-9]{1,19}$/;

/** Thiết lập → Sổ quỹ: the bank accounts and e-wallets money moves through, and the receipt/payment types. */
export function CashBookSettings() {
  const access = useCashAccess(), [tab, setTab] = useState<Tab>("Bank");
  const accounts = useRemote(useCallback((signal: AbortSignal) => listAccounts(undefined, true, signal), []));
  if (!access.settings) return <p role="alert">Bạn không có quyền xem thiết lập sổ quỹ.</p>;
  const count = (kind: "Bank" | "EWallet") => accounts.data?.filter((row) => row.kind === kind).length ?? 0;
  return <div className={managementStyles.theme}>
    <div className={styles.tabs} role="tablist" aria-label="Thiết lập sổ quỹ">
      <button type="button" role="tab" aria-selected={tab === "Bank"} onClick={() => setTab("Bank")}>Tài khoản ngân hàng<em>{count("Bank")}</em></button>
      <button type="button" role="tab" aria-selected={tab === "EWallet"} onClick={() => setTab("EWallet")}>Ví điện tử<em>{count("EWallet")}</em></button>
      <button type="button" role="tab" aria-selected={tab === "types"} onClick={() => setTab("types")}>Loại thu chi</button>
    </div>
    {tab === "types" ? <TypesTab canManage={access.manageSettings} />
      : accounts.loading ? <Skeleton /> : accounts.error ? <ListStateMessage error={accounts.error} onRetry={accounts.reload} />
      : <AccountsTab kind={tab} rows={(accounts.data ?? []).filter((row) => row.kind === tab)} canManage={access.manageSettings} owner={access.owner} onChanged={accounts.reload} />}
  </div>;
}

function AccountsTab({ kind, rows, canManage, owner, onChanged }: { kind: "Bank" | "EWallet"; rows: CashAccount[]; canManage: boolean; owner: boolean; onChanged(): void }) {
  const [editing, setEditing] = useState<CashAccount | "new">(), [error, setError] = useState<string>(), confirmation = useActionDialog(), { notify } = useToast();
  const bank = kind === "Bank", noun = bank ? "tài khoản ngân hàng" : "ví điện tử", addLabel = bank ? "Thêm tài khoản" : "Thêm ví";
  async function remove(row: CashAccount) {
    if (!(await confirmation.confirm(`Xóa tài khoản ${row.accountNumber} - ${row.providerName}? Tài khoản đã có phiếu thu chi sẽ được chuyển sang ngừng dùng.`))) return;
    const result = await removeAccount(row.id);
    if (result.status === "success") { setError(undefined); notify({ tone: "success", title: `Đã xóa tài khoản ${row.accountNumber}.` }); onChanged(); } else setError(errorText(result));
  }
  return <>{confirmation.dialog}
    {canManage && <div className={styles.toolbar}><Button className="w-auto" variant="secondary" onClick={() => setEditing("new")}><InterfaceIcon name="add" className="mr-1 size-4" />{addLabel}</Button></div>}
    <ErrorNotice error={error} />
    <div className={styles.tableWrap}><table className={styles.table}>
      <thead><tr><th>Số tài khoản</th><th>{bank ? "Ngân hàng" : "Ví điện tử"}</th><th>Chủ tài khoản</th><th>Ghi chú</th><th>Trạng thái</th>{canManage && <th className={styles.actions}>Thao tác</th>}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        <td>{row.accountNumber}{row.isReceivingAccount && <span className={styles.badge} title="Ngân hàng nhận tiền: dùng để nhận chuyển khoản và tạo mã VietQR khi bán hàng">Nhận VietQR</span>}</td>
        <td>{row.providerName}</td><td>{row.holderName}</td><td>{row.note || ""}</td>
        <td className={row.isActive ? undefined : styles.muted}>{row.isActive ? "Đang dùng" : "Ngừng dùng"}</td>
        {canManage && <td className={styles.actions}>
          {/* Visible words, not only an icon: the label starts the accessible name so voice control and screen readers agree. */}
          <button type="button" className={managementStyles.linkButton} aria-label={`Sửa ${row.accountNumber}`} onClick={() => setEditing(row)}>Sửa</button>
          {!row.isReceivingAccount && <button type="button" className={`${managementStyles.linkButton} ml-3`} aria-label={`Xóa ${row.accountNumber}`} onClick={() => void remove(row)}>Xóa</button>}
        </td>}
      </tr>)}
        {!rows.length && <tr><td colSpan={6} className={styles.muted}>Chưa có {noun} nào.{canManage && <> <button type="button" className={managementStyles.linkButton} onClick={() => setEditing("new")}>{addLabel}</button></>}</td></tr>}</tbody>
    </table></div>
    {bank && <p className={`${styles.muted} ${styles.after}`}>Tài khoản ngân hàng chỉ thêm và sửa ở đây.{owner && <> Tài khoản nhận tiền VietQR khi bán hàng được chọn tại <Link className={managementStyles.linkButton} href="/cooperative/receiving-bank-account">Ngân hàng nhận tiền</Link>; chỉ chọn được tài khoản đang dùng trong danh sách này.</>}</p>}
    {editing && <AccountDialog kind={kind} account={editing === "new" ? undefined : editing} onClose={(changed) => { setEditing(undefined); if (changed) { notify({ tone: "success", title: "Đã lưu tài khoản." }); onChanged(); } }} />}
  </>;
}

function AccountDialog({ kind, account, onClose }: { kind: "Bank" | "EWallet"; account?: CashAccount; onClose(changed: boolean): void }) {
  const bank = kind === "Bank", banks = useRemote(useCallback((signal: AbortSignal) => bank ? listBanks(signal) : Promise.resolve({ status: "success" as const, data: [] }), [bank]));
  const [values, setValues] = useState<AccountInput>({ kind, bankBin: account?.bankBin ?? "", providerName: account?.providerName ?? "", accountNumber: account?.accountNumber ?? "", holderName: account?.holderName ?? "", note: account?.note ?? "", isActive: account?.isActive ?? true });
  const [pending, setPending] = useState(false), [error, setError] = useState<string>(), locked = !!account?.isReceivingAccount;
  const set = (key: keyof AccountInput) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));
  async function save() {
    if (bank ? !values.bankBin : !values.providerName.trim()) { setError(bank ? "Chọn ngân hàng." : "Nhập tên ví điện tử."); return; }
    if (!values.accountNumber.trim() || !values.holderName.trim()) { setError("Nhập số tài khoản và chủ tài khoản."); return; }
    if (bank && !bankAccountNumberPattern.test(values.accountNumber.trim())) { setError("Số tài khoản ngân hàng gồm 1–19 chữ cái hoặc chữ số, không có khoảng trắng hay dấu."); return; }
    if (!bank && /\s/.test(values.accountNumber.trim())) { setError("Số tài khoản ví điện tử không có khoảng trắng."); return; }
    setPending(true); setError(undefined);
    const result = await saveAccount(values, account?.id, account?.rowVersion);
    setPending(false);
    if (result.status === "success") onClose(true);
    else setError(result.code === "MSG-GEN-02" ? "Tài khoản này đã có trong danh sách." : errorText(result));
  }
  return <Dialog open size="md" dismissible={!pending} title={`${account ? "Sửa" : "Thêm"} ${bank ? "tài khoản ngân hàng" : "ví điện tử"}`} onOpenChange={(open) => { if (!open) onClose(false); }}><div className={managementStyles.theme}>
    <div className={styles.formGrid}>
      {bank ? <Field label="Ngân hàng *" wide><SelectBox className={styles.input} disabled={banks.loading || locked} value={values.bankBin} onChange={set("bankBin")}><option value="">{banks.loading ? "Đang tải…" : "Chọn ngân hàng"}</option>{(banks.data ?? []).map((row) => <option key={row.bin} value={row.bin}>{row.shortName} - {row.name}</option>)}</SelectBox></Field>
        : <Field label="Ví điện tử *" wide><input className={styles.input} maxLength={100} placeholder="Ví dụ: MoMo, ZaloPay" value={values.providerName} onChange={set("providerName")} /></Field>}
      <Field label="Số tài khoản *"><input className={styles.input} maxLength={bank ? 19 : 50} autoComplete="off" readOnly={locked} value={values.accountNumber} onChange={bank ? (event) => setValues((current) => ({ ...current, accountNumber: event.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 19) })) : set("accountNumber")} /></Field>
      <Field label="Chủ tài khoản *"><input className={styles.input} maxLength={200} readOnly={locked} value={values.holderName} onChange={set("holderName")} /></Field>
      <Field label="Ghi chú" wide><input className={styles.input} maxLength={500} value={values.note} onChange={set("note")} /></Field>
      {account && !locked && <label className={`${styles.check} ${styles.formWide}`}><input type="checkbox" checked={values.isActive} onChange={(event) => setValues((current) => ({ ...current, isActive: event.target.checked }))} />Đang dùng</label>}
    </div>
    {locked && <p className={styles.muted}>{formatMessage({ code: "MSG-CASH-03" })}</p>}
    <ErrorNotice error={error} />
    <footer className={styles.foot}><div /><div><Button className="w-auto" variant="secondary" disabled={pending} onClick={() => onClose(false)}>Bỏ qua</Button><Button className="w-auto" isPending={pending} onClick={() => void save()}>Lưu</Button></div></footer>
  </div></Dialog>;
}

function TypesTab({ canManage }: { canManage: boolean }) {
  const types = useRemote(useCallback((signal: AbortSignal) => listTypes(undefined, signal), []));
  const [editing, setEditing] = useState<{ direction: CashDirection; type?: VoucherType }>();
  if (types.loading) return <Skeleton />;
  if (types.error) return <ListStateMessage error={types.error} onRetry={types.reload} />;
  const section = (direction: CashDirection) => {
    const rows = (types.data ?? []).filter((type) => type.direction === direction), word = direction === "Receipt" ? "thu" : "chi";
    return <section key={direction} className={styles.typeSection}>
      <div className={`${styles.labelRow} ${styles.sectionHead}`}><strong>Loại {word}</strong>{canManage && <Button className="w-auto" variant="secondary" onClick={() => setEditing({ direction })}><InterfaceIcon name="add" className="mr-1 size-4" />Tạo loại {word}</Button>}</div>
      <table className={styles.table}><thead><tr><th>Tên loại {word}</th><th>Danh mục</th><th>Mô tả</th><th>Hạch toán KQKD</th>{canManage && <th className={styles.actions}>Thao tác</th>}</tr></thead>
        <tbody>{rows.map((type) => <tr key={type.id}>
          <td>{type.name}{type.isSystem && <span className={styles.badge}>Hệ thống</span>}</td><td>{categoryLabel[type.category]}</td><td>{type.description || ""}</td><td>{type.countsInResult ? "Có" : "Không"}</td>
          {canManage && <td className={styles.actions}>{!type.isSystem && <button type="button" className={managementStyles.linkButton} aria-label={`Sửa ${type.name}`} onClick={() => setEditing({ direction, type })}>Sửa</button>}</td>}
        </tr>)}</tbody></table>
    </section>;
  };
  return <>{section("Receipt")}{section("Payment")}
    {editing && <TypeDialog direction={editing.direction} type={editing.type} onClose={(changed) => { setEditing(undefined); if (changed) types.reload(); }} />}</>;
}
