"use client";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FilterPills, HelpLink, ManagementLayout } from "@/components/ui/management-screen/management-layout";
import { ColumnPicker, ListStateMessage, ManagementPagination, ManagementScroller, type SortState } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import type { TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { useStoredValue } from "@/components/ui/management-screen/use-stored-value";
import { useToast } from "@/components/ui/toast-provider";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { ReadOnlyZonesProvider } from "@/features/farming-management/read-only-zones";
import { useZoneFilter, ZoneFilterField, type ZoneFilter } from "@/features/api-workspace/zone-filter";
import { PinnedZoneField, useLinkedZoneSettled, usePinnedZone } from "@/features/farming-management/header-linked-zone";
import { useZoneChoice } from "@/features/farming-management/use-zone-choice";
import { useUnsavedGuard } from "@/features/farming-management/use-unsaved-guard";
import { ListSkeleton } from "@/features/farming-management/detail-parts";
import { operationAllowed } from "@/features/operations/permissions";
import { useRemote } from "@/features/operations/ui";
import { DISCONTINUED, type ZoneRow } from "@/features/zones-api/zone-model";
import { nurseryService } from "./service";
import { NurseryTable, defaultNurseryColumns, nurseryColumns } from "./nursery-table";
import { NurseryStartEntry } from "./nursery-start-dialog";
import { NurseryCompleteDialog, type CompletionMode } from "./nursery-complete-dialog";
import { NurseryDetailPanel } from "./nursery-detail-panel";
import type { NurseryDetail } from "./contracts";
import { useRememberedFilter } from "@/components/ui/management-screen/use-remembered-filters";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { nurserySeedHref } from "@/features/seed-lots/seed-lot-actions";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";

export function NurseryScreen() {
  const { identity, permissions } = useApiWorkspace(), params = useSearchParams();
  const allowed = (zone: ZoneRow) => operationAllowed("cultivation-cycles", identity, permissions.functionPermissions, "View", zone.id);
  // The list follows the header zone chip (two-way); the zone choice only supplies the zones a nursery may be started in and the discontinued zone a link may name.
  const filter = useZoneFilter(), zones = useZoneChoice(allowed), settled = useLinkedZoneSettled(filter, params.get("zoneId"));
  // A discontinued zone is here only because a link opened it: read-only.
  const readOnlyZones = useMemo(() => new Set(zones.zones.filter(zone => zone.statusId === DISCONTINUED).map(zone => zone.id)), [zones.zones]);
  if (!operationAllowed("cultivation-cycles", identity, permissions.functionPermissions)) return <p role="alert">Bạn không có quyền xem ươm giống.</p>;
  if (!zones.remote.data || !settled) return zones.remote.error ? <ListStateMessage error={zones.remote.error} onRetry={zones.remote.reload} /> : <ListSkeleton />;
  // `lot` (from the Lô giống screen) opens the start dialog with that seed lot chosen; `seed=1` with a `code` opens that batch's seeding plan ("Thả giống vào bè").
  return <ReadOnlyZonesProvider value={readOnlyZones}><NurseryDirectory key={`${params.get("code") ?? ""}:${params.get("zoneId") ?? ""}:${params.get("lot") ?? ""}:${params.get("seed") ?? ""}`} zones={zones.zones} filter={filter} initialZone={params.get("zoneId") ?? ""} initialLot={params.get("lot") ?? ""} /></ReadOnlyZonesProvider>;
}
function NurseryDirectory({ zones, filter, initialZone, initialLot }: { zones: readonly ZoneRow[]; filter: ZoneFilter; initialZone: string; initialLot: string }) {
  const params = useSearchParams(), code = params.get("code") ?? "", seedLink = !!code && params.get("seed") === "1";
  const { identity, permissions } = useApiWorkspace(), { notify } = useToast(), planRights = usePlanRights();
  const guard = useUnsavedGuard();
  // A link to a discontinued zone shows that zone alone (read-only) until the rail or the header picks another zone.
  const linkedZone = zones.find(zone => zone.id === initialZone && zone.statusId === DISCONTINUED);
  const { pinnedId, release } = usePinnedZone(filter, linkedZone?.id);
  // More than one zone listed: each row says which zone it belongs to.
  const manyZones = !pinnedId && filter.selectedIds.length > 1;
  const [search, setSearch] = useState(code), [status, setStatus] = useRememberedFilter("nursery", "status", "", { linked: !!code });
  const [time, setTime] = useRememberedFilter<TimeRangeValue>("nursery", "time", { kind: "preset", preset: "all", from: "", to: "" }, { linked: !!code });
  const [sort, setSort] = useState<SortState>({ key: "code", direction: "desc" }), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10);
  const [expanded, setExpanded] = useState<string>(), [linkPlaced, setLinkPlaced] = useState(!code), [detailVersion, setDetailVersion] = useState(0);
  const [creating, setCreating] = useState(!!initialLot), [completing, setCompleting] = useState<{ batch: NurseryDetail; mode: CompletionMode }>();
  const [stored, store] = useStoredValue("omts-columns-nursery-v3", defaultNurseryColumns.join(",")), visible = nurseryColumns.filter(column => stored.split(",").includes(column.key)).map(column => column.key);
  const list = useRemote(useCallback((signal: AbortSignal) => nurseryService.list({ ...(pinnedId ? { zoneId: pinnedId } : filter.apiZoneIds ? { zoneIds: filter.apiZoneIds } : {}), search, status: status || "all", ...(time.from ? { from: time.from } : {}), ...(time.to ? { to: time.to } : {}), page: String(page), pageSize: String(pageSize), sortBy: sort.key, sortDir: sort.direction }, signal),
    [pinnedId, filter.apiZoneIds, search, status, time.from, time.to, page, pageSize, sort.key, sort.direction]));
  // A header change (chip or rail) starts the list again from its first page.
  const [shownZones, setShownZones] = useState(filter.apiZoneIds);
  if (shownZones !== filter.apiZoneIds) { setShownZones(filter.apiZoneIds); setPage(1); setExpanded(undefined); }
  const rows = list.data?.items ?? [];
  if (!linkPlaced && list.data) { setLinkPlaced(true); setExpanded(rows.find(row => row.code === code)?.id); }
  const change = (action: () => void) => void guard.leave(() => { action(); setPage(1); setExpanded(undefined); });
  /**
   * After a save the rows refresh quietly (no skeleton, so the open row stays open); the open detail is rebuilt (and read again) only when a dialog of this screen saved it. A save made inside the detail already put the
   * answered batch in place, so reading it again would only cost another round of detail queries.
   */
  function saved(batch: NurseryDetail, action = batch.statusId === 4003 ? "Đã hủy đợt ươm" : batch.statusId === 4004 ? "Đã đóng đợt ươm" : "Đã cập nhật đợt ươm", reloadDetail = true) {
    setCreating(false); setCompleting(undefined); if (reloadDetail) setDetailVersion(value => value + 1); list.refresh(); notify({ tone: "success", title: `${action} ${batch.code}.`, ...nextStep(batch) });
  }
  /** What the toast offers after a save: a new batch leads to its record (where "Hoàn tất ươm" is), a batch waiting in the pool to its seeding plan when the account may plan it. */
  function nextStep(batch: NurseryDetail): { description?: string; action?: { label: string; href: string } } {
    const href = farmingReferenceHref("nursery", { code: batch.code });
    if (batch.statusId === 4001) return { description: "Khi ươm xong, mở đợt ươm và bấm Hoàn tất ươm để ghi số mảnh còn sống.", action: { label: "Mở đợt ươm", href } };
    if (batch.statusId === 4002 && batch.remaining > 0) return planRights.can("Create", batch.zoneId)
      ? { description: "Bước tiếp theo: lập kế hoạch thả giống từ đợt ươm này và chọn bè.", action: { label: "Thả giống vào bè", href: nurserySeedHref(batch.code) } }
      : { description: "Bước tiếp theo: thả giống từ đợt ươm này vào bè. Người có quyền lập kế hoạch ngày làm sẽ lập kế hoạch thả giống." };
    return {};
  }
  const createZones = zones.filter(zone => zone.statusId === 101 && operationAllowed("cultivation-cycles", identity, permissions.functionPermissions, "Create", zone.id));
  const filters = <>
    {linkedZone && pinnedId
      ? <PinnedZoneField zone={linkedZone} filter={filter} legend="Vùng ươm" beforeChange={apply => change(apply)} onRelease={release} />
      : <ZoneFilterField filter={filter} legend="Vùng ươm" beforeChange={apply => change(apply)} />}
    <FilterPills legend="Trạng thái" name="nursery-status" value={status} onChange={value => change(() => setStatus(value))} options={[["nursing", "Đang ươm"], ["completed", "Chờ thả"], ["closed", "Đã đóng"], ["cancelled", "Đã hủy"]]} />
    <TimeRangeFilter legend="Ngày bắt đầu ươm" value={time} onChange={value => change(() => setTime(value))} />
  </>;
  return <ManagementLayout storageKey="nursery" icon="product" title="Ươm giống" filters={filters} search={<input type="search" aria-label="Tìm đợt ươm" placeholder="Theo mã, lô giống, nhà cung cấp" maxLength={200} value={search} onChange={event => change(() => setSearch(event.target.value))} />}
    actions={<>{!!createZones.length && !pinnedId && <Button key="start-nursery" type="button" className="w-auto" onClick={() => void guard.leave(() => { setExpanded(undefined); setCreating(true); })}>+ Bắt đầu ươm</Button>}<ColumnPicker columns={manyZones ? nurseryColumns.filter(column => column.key !== "zone") : nurseryColumns} visible={visible} onChange={keys => store(keys.join(","))} /><HelpLink /></>}
    footer={<ManagementPagination page={page} pageSize={pageSize} total={list.data?.total ?? 0} unit="đợt ươm" disabled={list.loading} onPage={next => void guard.leave(() => { setPage(next); setExpanded(undefined); })} onPageSize={size => change(() => setPageSize(size))} />}>
    {guard.dialog}
    <ManagementScroller busy={list.loading}>
      {list.loading ? <ListSkeleton /> : list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại đợt ươm" /> : !rows.length ? <ListStateMessage>{search || status || time.from ? "Không có đợt ươm phù hợp bộ lọc. Bỏ bớt bộ lọc hoặc đổi từ khóa để xem thêm." : createZones.length && !pinnedId ? "Chưa có đợt ươm giống nào. Bấm + Bắt đầu ươm để đưa giống từ một lô giống trong kho vào ươm." : "Chưa có đợt ươm giống nào trong vùng đang xem."}</ListStateMessage>
        : <NurseryTable rows={rows} visible={manyZones && !visible.includes("zone") ? [...visible, "zone"] : visible} sort={sort} onSort={next => change(() => setSort(next))} expanded={expanded} onToggle={id => void guard.leave(() => setExpanded(value => value === id ? undefined : id))} detail={row => <NurseryDetailPanel key={`${row.id}:${detailVersion}`} id={row.id} zoneId={row.zoneId} guard={guard} openSeeding={seedLink && row.code === code} onChanged={batch => saved(batch, undefined, false)} onCorrect={batch => setCompleting({ batch, mode: "survivors" })} onComplete={batch => setCompleting({ batch, mode: "complete" })} />} />}
    </ManagementScroller>
    {creating && createZones.length > 0 && !pinnedId && <NurseryStartEntry zones={createZones.some(zone => zone.id === filter.singleZoneId) ? createZones.filter(zone => zone.id === filter.singleZoneId) : createZones} initialLotId={initialLot} onClose={() => setCreating(false)} onSaved={batch => saved(batch, "Đã bắt đầu ươm giống, đợt")} />}
    {completing && <NurseryCompleteDialog batch={completing.batch} mode={completing.mode} onClose={() => setCompleting(undefined)} onSaved={batch => saved(batch, completing.mode === "complete" ? "Đã hoàn tất ươm, đợt" : "Đã sửa số sống sót (ước tính), đợt")} />}
  </ManagementLayout>;
}
