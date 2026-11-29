"use client";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { workspaceError } from "@/features/api-workspace/workspace-error";
import { ManagementHeading } from "@/components/ui/management-page";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { listAccounts } from "@/features/cash-book/repository";
import type { CashAccount } from "@/features/cash-book/contracts";
import { ErrorNotice, Select, Skeleton, displayTime, useRemote } from "@/features/operations/ui";
import { formatMessage } from "@/shared/messages/message-catalog";
import { oldCodesText } from "./old-codes-text";
import type { ReceivingAccount } from "./contracts";
import { readReceivingAccount, saveReceivingAccount } from "./repository";

export const CASH_BOOK_SETTINGS_HREF = "/settings?section=cash-book";

export function ReceivingAccountScreen() {
  const { identity } = useApiWorkspace();
  if (identity.subjectType !== "CooperativeOwner") return <p role="alert">Bạn không có quyền quản lý tài khoản nhận tiền.</p>;
  return <ReceivingAccountLoader />;
}
function ReceivingAccountLoader() {
  const remote = useRemote(useMemo(() => readReceivingAccount, []));
  return <section><ManagementHeading title="Ngân hàng nhận tiền" description="Chọn một tài khoản ngân hàng của Sổ quỹ để nhận chuyển khoản và tạo mã VietQR." icon="payment" /><ErrorNotice error={remote.error} />{remote.loading ? <Skeleton /> : remote.data && <ReceivingAccountForm key={remote.data.rowVersion} initial={remote.data} onSaved={remote.reload} />}{remote.error && <Button className="mt-4 w-auto" variant="secondary" onClick={remote.reload}>Tải lại tài khoản hiện tại</Button>}</section>;
}

/** Only the bank accounts that are in use and name a bank of the list can receive VietQR. */
const choosable = (rows: readonly CashAccount[] | undefined) => (rows ?? []).filter((row) => row.kind === "Bank" && row.isActive && !!row.bankBin);
const accountText = (row: CashAccount) => `${row.providerName} · ${row.accountNumber} · ${row.holderName}`;

function ReceivingAccountForm({ initial, onSaved }: { initial: ReceivingAccount; onSaved(): void }) {
  const accounts = useRemote(useCallback((signal: AbortSignal) => listAccounts("Bank", false, signal), []));
  const rows = choosable(accounts.data);
  const [picked, setPicked] = useState(initial.account?.cashAccountId ?? "");
  const [pending, setPending] = useState(false), [stale, setStale] = useState(false), [error, setError] = useState<string>();
  const active = useRef(false), dialog = useActionDialog(), { notify } = useToast();
  const chosen = rows.find((row) => row.id === picked);

  async function save() {
    if (active.current || !chosen) return;
    active.current = true; setPending(true); setError(undefined);
    try {
      const body = { cashAccountId: chosen.id, confirmAccount: false, rowVersion: initial.rowVersion };
      let result = await saveReceivingAccount(body);
      if (result.status === "error" && result.code === "MSG-DEBT-01" && result.httpStatus === 409) {
        const question = formatMessage({ code: "MSG-DEBT-01", params: { old_codes_text: oldCodesText("oldCodesCount" in result ? result.oldCodesCount : undefined), account_number: chosen.accountNumber, bank_name: chosen.providerName, account_holder: chosen.holderName } });
        if (!(await dialog.confirm(question))) return;
        result = await saveReceivingAccount({ ...body, confirmAccount: true });
      }
      if (result.status === "success") { notify({ tone: "success", title: `Đã chọn tài khoản ${chosen.accountNumber} làm ngân hàng nhận tiền.` }); onSaved(); return; }
      if (result.code === "MSG-DEBT-02") setError(formatMessage({ code: "MSG-DEBT-02", params: { account_number: chosen.accountNumber, bank_name: chosen.providerName } }));
      else setError(workspaceError(result));
      // A conflict or an unclear answer: the receiving account may have changed, so read it again before another try.
      setStale(result.uncertain || result.code === "MSG06");
    } finally { active.current = false; setPending(false); }
  }

  const account = initial.account;
  return <div className="mt-5 max-w-3xl">{dialog.dialog}
    {account ? <dl className="mb-6 grid gap-4 border-y border-border py-4 sm:grid-cols-2"><div><dt className="text-sm text-text-muted">Ngân hàng nhận tiền</dt><dd className="font-medium">{account.bankName} · {account.accountNumber}</dd></div><div><dt className="text-sm text-text-muted">Chủ tài khoản</dt><dd className="font-medium">{account.accountHolderName}</dd></div><div><dt className="text-sm text-text-muted">Được chấp nhận lúc</dt><dd>{displayTime(account.acceptedAt)}</dd></div></dl>
      : <p className="mb-5 text-sm text-text-muted">Hợp tác xã chưa chọn tài khoản nhận tiền.</p>}
    <ErrorNotice error={error ?? accounts.error} />
    {accounts.loading ? <Skeleton /> : accounts.error ? <Button className="w-auto" variant="secondary" onClick={accounts.reload}>Tải lại danh sách tài khoản</Button>
      : !rows.length ? <div className="rounded-control border border-border p-4"><p className="font-medium">Chưa có tài khoản ngân hàng trong Sổ quỹ</p><p className="mt-1 text-sm text-text-muted">Tài khoản nhận tiền được chọn từ các tài khoản ngân hàng đang dùng trong Sổ quỹ. Hãy thêm tài khoản ở thiết lập Sổ quỹ, rồi quay lại đây để chọn.</p><Link className="mt-3 inline-block text-sm font-medium text-primary underline" href={CASH_BOOK_SETTINGS_HREF}>Thêm tài khoản ngân hàng ở Sổ quỹ</Link></div>
      : <form onSubmit={(event) => { event.preventDefault(); void save(); }}><fieldset disabled={pending || stale} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Select label="Tài khoản nhận tiền *" required value={picked} onChange={(event) => setPicked(event.target.value)}><option value="">Chọn tài khoản ngân hàng</option>{rows.map((row) => <option key={row.id} value={row.id}>{accountText(row)}</option>)}</Select></div>
        <Button type="submit" className="w-auto sm:col-span-2 sm:justify-self-start" disabled={!chosen} isPending={pending}>Kiểm tra và dùng tài khoản</Button>
      </fieldset>
      <p className="mt-4 text-sm text-text-muted">Tài khoản ngân hàng chỉ thêm và sửa ở <Link className="font-medium text-primary underline" href={CASH_BOOK_SETTINGS_HREF}>thiết lập Sổ quỹ</Link>. Tài khoản đang được chọn không thể đổi ngân hàng, số tài khoản hay tên chủ tài khoản; muốn sửa, hãy chọn tài khoản khác trước.</p></form>}
    {stale && <section className="mt-4 rounded-control border border-border p-4"><p role="alert" className="text-sm">Dữ liệu có thể đã thay đổi. Hãy tải lại tài khoản hiện tại để đối chiếu trước khi chọn lại.</p><Button className="mt-3 w-auto" variant="secondary" onClick={onSaved}>Tải lại tài khoản hiện tại</Button></section>}
  </div>;
}
