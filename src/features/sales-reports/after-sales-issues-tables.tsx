"use client";
import Link from "next/link";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { invoiceHref } from "@/features/customers/customer-links";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { PostSaleGroup, PostSaleItemList, PostSaleReport } from "./post-sale-contracts";
import { count, kg, vnd } from "./report-format";
import { ReportCard, ReportTable, RowLinkButton, type ReportColumn } from "./report-parts";

/** Backend đặt tên tiếng Anh cho nhóm khách không có hồ sơ. */
export const postSaleLabel = (group: Pick<PostSaleGroup, "key" | "label">) => group.key === "walk-in" ? "Khách lẻ" : group.label;

const FIGURES: readonly [keyof PostSaleReport["totals"] & string, string, (value: number | null) => string][] = [
  ["claimsSent", "Khiếu nại đã gửi", count], ["claimsAwaiting", "Chờ phản hồi", count], ["claimsRejected", "Từ chối", count], ["claimsAccepted", "Chấp nhận", count],
  ["returnsCount", "Phiếu trả hàng", count], ["returnedKg", "Hàng trả", kg], ["discardedKg", "Hàng hủy", kg], ["returnsValue", "Giá trị trả", vnd],
  ["priceCutsCount", "Lần giảm giá", count], ["priceCutsAmount", "Tiền giảm giá", vnd], ["cancelledCount", "Hóa đơn đã hủy", count], ["cancelledTotal", "Tiền hóa đơn hủy", vnd],
];

type GroupsProps = Readonly<{
  caption: string; firstHeader: string; groups: readonly PostSaleGroup[]; totals: PostSaleGroup; openKey?: string; onOpen(group: PostSaleGroup): void;
}>;

/** Bảng số liệu theo nhóm; bấm tên nhóm để xem từng vấn đề. */
export function PostSaleGroupsTable({ caption, firstHeader, groups, totals, openKey, onOpen }: GroupsProps) {
  const columns: ReportColumn<PostSaleGroup>[] = [
    { key: "name", header: firstHeader, total: "Tổng toàn kỳ", cell: (row) => <RowLinkButton pressed={openKey === row.key} onClick={() => onOpen(row)}>{postSaleLabel(row)}</RowLinkButton> },
    ...FIGURES.map(([key, header, format]) => ({ key, header, numeric: true, total: format(totals[key] as number | null), cell: (row: PostSaleGroup) => format(row[key as keyof PostSaleGroup] as number | null) })),
  ];
  return <ReportTable caption={caption} columns={columns} rows={groups} rowKey={(row) => row.key} selectedKey={openKey} />;
}

const TYPE = { claim: "Khiếu nại", return: "Trả hàng", priceCut: "Giảm giá sau bán", cancellation: "Hủy hóa đơn" } as const;
const STATUS = { awaitingResponse: "Chờ phản hồi", rejected: "Từ chối", accepted: "Chấp nhận" } as const;
type Item = PostSaleItemList["items"][number];

const itemColumns: ReportColumn<Item>[] = [
  { key: "date", header: "Ngày", cell: (row) => formatVietnameseDate(row.date) },
  { key: "type", header: "Loại", cell: (row) => row.status ? `${TYPE[row.type]} (${STATUS[row.status].toLocaleLowerCase("vi")})` : TYPE[row.type] },
  { key: "invoice", header: "Hóa đơn", cell: (row) => <Link href={invoiceHref(row.invoiceCode)} className="font-semibold text-primary underline">{row.invoiceCode}</Link> },
  { key: "customer", header: "Khách hàng", cell: (row) => row.customer?.name ?? "Khách lẻ" },
  { key: "note", header: "Ghi chú hoặc lý do", cell: (row) => row.noteOrReason ?? "—" },
  { key: "amount", header: "Số tiền", numeric: true, cell: (row) => vnd(row.amount) },
];

type ItemsProps = Readonly<{ label: string; data?: PostSaleItemList | null; loading: boolean; error?: string; onRetry(): void }>;

/** Các vấn đề của nhóm đang mở, mới nhất trước. */
export function PostSaleItemsCard({ label, data, loading, error, onRetry }: ItemsProps) {
  // Một hóa đơn có thể có nhiều vấn đề cùng loại, cùng ngày nên khóa dòng kèm vị trí.
  const rows = data?.items.map((item, index) => ({ ...item, rowKey: `${item.type}-${item.invoiceId}-${index}` })) ?? [];
  return (
    <ReportCard title={`Các vấn đề của ${label}`}>
      {loading && <p role="status" className="text-sm text-text-muted">Đang tải...</p>}
      {error && <ListStateMessage error={error} onRetry={onRetry} />}
      {data && !rows.length && <ListStateMessage>Nhóm này chưa có vấn đề nào trong kỳ.</ListStateMessage>}
      {rows.length > 0 && <ReportTable caption={`Các vấn đề của ${label}`} columns={itemColumns} rows={rows} rowKey={(row) => (row as Item & { rowKey: string }).rowKey} />}
    </ReportCard>
  );
}
