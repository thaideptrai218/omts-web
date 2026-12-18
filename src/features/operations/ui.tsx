"use client";
import { formatVndWithSymbol } from "@/shared/format/vnd";
import { SelectBox } from "@/components/ui/select-box";
import { BackToOverviewLink, isPermissionDenied } from "@/components/feedback/permission-denied-notice";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { DataGrid, type DataGridSort } from "@/components/ui/data-grid";
import { ManagementPagination } from "@/components/ui/management-screen/management-table";
import { DateInputField } from "@/components/ui/management-screen/date-input-field";
import { TimeInputField } from "@/components/ui/management-screen/time-input-field";
import { ManagementHeading } from "@/components/ui/management-page";
import type { InterfaceIconName } from "@/components/ui/interface-icon";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { useRefreshOnReturn } from "@/shared/hooks/use-refresh-on-return";
import { workspaceError } from "@/features/api-workspace/workspace-error";
import { hrProblemMessage } from "@/shared/messages/hr-problem";
import { farmingErrorText } from "@/features/cultivation-api/farming-error-text";

export function operationError(result: Exclude<WorkspaceResult<unknown>, { status: "success" }>) {
  const farming = farmingErrorText(result);
  if (farming !== undefined) return farming;
  if (result.httpStatus === 401 && result.uncertain) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại và đối chiếu kết quả trước khi lập lượt mới.";
  const hr = hrProblemMessage(result.code, result.hrProblem);
  if (hr) return hr;
  const messages: Record<string, string> = { MSG41: "Số tiền phải là bội số của 1.000 đồng.", MSG45: "Số tiền hoặc số lượng vượt mức cho phép. Hãy đối chiếu số còn nợ hoặc số còn được trả.",
    "MSG-SALE-13": "Chưa dùng được VietQR vì hợp tác xã chưa có tài khoản nhận tiền. Hãy chọn cách thanh toán khác và nhờ Chủ hợp tác xã thiết lập tài khoản.",
    "MSG-SALE-14": "Chuyển khoản chưa về. Dừng giao dịch này? Hóa đơn không được lưu, mã chỉ giữ trong nhật ký. Hãy trả lại tiền mặt đã nhận (nếu có) và giữ nguyên hàng.",
    "MSG-CUSTOMER-01": "Khách hàng đang vượt hạn mức công nợ nên hóa đơn này không được để lại công nợ. Hãy thu đủ tiền, hoặc thu bớt công nợ cũ của khách trước.",
    "MSG-SALE-20": "Hóa đơn đã có phiếu trả hàng nên không thể sửa hoặc hủy.",
    "MSG-SALE-21": "Hóa đơn khách lẻ không có hồ sơ khách hàng nên không thể tăng tổng tiền. Hãy lập hóa đơn mới cho phần hàng thêm.",
    "MSG-CLAIM-03": "Hóa đơn đã bị hủy hoặc đã trả hàng nên chưa thể chấp nhận khiếu nại này.",
    "MSG-PURCHASE-05": "Khoản chi vượt công nợ hiện tại. Hãy đối chiếu và xác nhận phần trả trước nếu muốn tiếp tục.",
    "MSG-PURCHASE-06": "Mã giao dịch ngân hàng đã được ghi nhận. Hãy đối chiếu trước khi xác nhận dùng lại mã này.",
    "MSG-GEN-09": "Trạng thái hiện tại không cho phép thao tác. Hãy đọc dữ liệu mới để đối chiếu.",
    MSG59: "Số lượng phải lớn hơn 0, tối đa 3 chữ số thập phân; đơn giá phải là số nguyên không âm.", MSG61: "Trạng thái hiện tại không cho phép thao tác này. Hãy tải dữ liệu mới để kiểm tra.",
    MSG28: "Ngưỡng tối thiểu phải nhỏ hơn ngưỡng tối đa.", MSG05: "Chưa thể xử lý tệp. Hãy kiểm tra kết quả trước khi tải lại.", MSG04: "Dịch vụ chưa phản hồi. Hãy kiểm tra bản ghi đã lưu trước khi thử lại." };
  return result.code && messages[result.code] || workspaceError(result);
}

export const control = "omts-control mt-1";
export function OperationHeading({ title, description, icon, children }: { title: string; description: string; icon: InterfaceIconName; children?: ReactNode }) {
  return <ManagementHeading title={title} description={description} icon={icon}>{children}</ManagementHeading>;
}
export function FilterPanel({ children, columns = "four" }: { children: ReactNode; columns?: "two" | "three" | "four" }) {
  const grid = columns === "two" ? "sm:grid-cols-2" : columns === "three" ? "sm:grid-cols-2 xl:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4";
  return <div className={`grid items-end gap-3 rounded-card border border-border bg-[#fafbf9] p-3.5 ${grid}`}>{children}</div>;
}
export function Field({ label, ref, ...props }: ComponentProps<"input"> & { label: string }) {
  if (props.type === "date" || props.type === "datetime-local") {
    return <DateInputField {...props} label={label} ref={ref} />;
  }
  // The browser's own time input is a native picker too; use the shared clock field.
  if (props.type === "time") return <TimeInputField {...props} label={label} />;
  return <label className="block text-xs font-medium text-text-muted">{label}<input {...props} ref={ref} className={control} /></label>;
}
export function Select({ label, children, ...props }: ComponentProps<typeof SelectBox> & { label: string }) {
  return <label className="block text-xs font-medium text-text-muted">{label}<SelectBox aria-label={label} {...props} className={control}>{children}</SelectBox></label>;
}
export function Note({ label, ...props }: ComponentProps<"textarea"> & { label: string }) {
  return <label className="block text-xs font-medium text-text-muted">{label}<textarea rows={3} {...props} className={control} /></label>;
}
export function ErrorNotice({ error }: { error?: string }) {
  if (!error) return null;
  // A refused permission cannot be fixed by retrying: say so and offer the overview.
  return <div role="alert" className="my-4 grid gap-1 rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger"><p>{error}</p>{isPermissionDenied(error) && <BackToOverviewLink />}</div>;
}
export function Skeleton() { return <div role="status" aria-label="Đang tải dữ liệu" className="my-5 space-y-3">{[1, 2, 3].map((id) => <div key={id} className="omts-skeleton h-14 rounded-control" />)}</div>; }
export function Money({ value }: { value: number | null | undefined }) { return <span data-currency>{value == null ? "—" : formatVndWithSymbol(value)}</span>; }
export const money = (value: number | null | undefined) => value == null ? "—" : formatVndWithSymbol(value);
export function businessToday() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function businessTime(value: string | Date = new Date()) {
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
  return parts.replace(" ", "T");
}
export const toApiTime = (value: string) => value ? `${value.length === 16 ? value + ":00" : value}+07:00` : null;
export const displayTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
export const statusLabel = (value: string | number) => ({ "1701": "Nháp", "1702": "Hoàn thành", "1703": "Đã hủy", "1801": "Đã ghi nhận", "1802": "Đã hủy", DRAFT: "Nháp", CONFIRMED: "Đã xác nhận", ACTIVE: "Đang hiệu lực", SUPERSEDED: "Đã hiệu chỉnh", CORRECTED: "Đã hiệu chỉnh", VOIDED: "Đã hủy", Active: "Đang cảnh báo", None: "Không", Corrected: "Đã hiệu chỉnh", Voided: "Đã hủy" }[String(value)] ?? String(value));
export const methodLabel = (value: string) => ({ Cash: "Tiền mặt", BankTransfer: "Chuyển khoản", Other: "Khác" }[value] ?? value);
export function MethodOptions() { return <><option value="Cash">Tiền mặt</option><option value="BankTransfer">Chuyển khoản</option><option value="Other">Khác</option></>; }
export function DataTable({ headings, children, empty, responsive, sort }: { headings: string[]; children: ReactNode; empty?: boolean; responsive?: boolean; sort?: DataGridSort }) {
  return <div className="my-4"><DataGrid headings={headings} empty={empty} responsive={responsive} sort={sort}>{children}</DataGrid></div>;
}
export function Paging({ page, total, pageSize = 20, disabled, onChange }: { page: number; total: number; pageSize?: number; disabled?: boolean; onChange(page: number): void }) {
  // One look for every pager: the management screens' footer (first/previous/page box/next/last and the range). Size stays the caller's.
  return <ManagementPagination page={page} pageSize={pageSize} total={total} unit="bản ghi" disabled={disabled} onPage={onChange} />;
}
export function useRemote<T>(loader: (signal: AbortSignal) => Promise<WorkspaceResult<T>>) {
  const [data, setData] = useState<T>(), [error, setError] = useState<string>(), [loading, setLoading] = useState(true), [version, setVersion] = useState(0);
  // A silent refresh (after a mutation) keeps the current data and shows no loading state; a plain reload starts over.
  // A background read (the user came back to the page) is silent too and also keeps the data when it fails.
  const silent = useRef(false), background = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      const quiet = silent.current, behind = background.current; silent.current = false; background.current = false;
      if (!quiet) { setLoading(true); setData(undefined); }
      if (!behind) setError(undefined);
      // A loader that throws instead of returning an error result must still end the loading state, or the screen waits forever.
      return Promise.resolve().then(() => loader(controller.signal)).catch((): WorkspaceResult<T> => ({ status: "error", httpStatus: 0, uncertain: false })).then((result) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        if (result.status === "success") { setData(result.data); setError(undefined); }
        else if (!behind) { if (quiet) setData(undefined); setError(operationError(result)); }
      });
    });
    return () => controller.abort();
  }, [loader, version]);
  // Stable identities: callers list them as dependencies, and a new function every render re-ran their effects and memos.
  const reload = useCallback(() => setVersion((current) => current + 1), []);
  const refresh = useCallback(() => { silent.current = true; setVersion((current) => current + 1); }, []);
  // Coming back to the page reads again quietly, so records another user added meanwhile appear.
  useRefreshOnReturn(useCallback(() => { silent.current = true; background.current = true; setVersion((current) => current + 1); }, []), data !== undefined);
  return { data, error, loading, reload, refresh };
}
export function useMutation() {
  const [pending, setPending] = useState(false), [error, setError] = useState<string>(), [blocked, setBlocked] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [failure, setFailure] = useState<Exclude<WorkspaceResult<unknown>, { status: "success" }>>();
  const active = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function run<T>(action: () => Promise<WorkspaceResult<T>>, readOnly = false): Promise<T | undefined> {
    if (active.current || blocked && !readOnly) return undefined;
    active.current = true; setPending(true); setError(undefined); setFailure(undefined);
    let result: WorkspaceResult<T>;
    try { result = await action(); } catch { result = { status: "error", httpStatus: 0, uncertain: !readOnly }; }
    active.current = false;
    if (!mounted.current) return undefined;
    setPending(false);
    if (result.status === "success") return result.data;
    setError(operationError(result)); setFailure(result);
    if (!readOnly) { setBlocked(result.uncertain || result.code === "MSG06" || (result.code === "MSG-GEN-06" && !result.problem?.raftCodes?.length)); if (result.uncertain) setUncertain(true); }
    return undefined;
  }
  return { pending, error, failure, blocked, uncertain, run, busy: () => active.current, reviewed: () => { if (!active.current) { setBlocked(false); setError(undefined); setFailure(undefined); } } };
}
