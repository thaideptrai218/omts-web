"use client";
import { ManagementPagination } from "@/components/ui/management-screen/management-table";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { countNounFor } from "./api-resource-presentation";
import type { ResourceKey } from "./resources";
import type { ApiPage } from "./workspace-repository";

/** Record count plus the grid/table toggle shown above the zone and raft lists. */
export function ResourceViewToggle({
  resource,
  total,
  view,
  onViewChange,
}: {
  resource: ResourceKey;
  total: number;
  view: "grid" | "table";
  onViewChange(view: "grid" | "table"): void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-text-muted">
        {total} {resource === "zones" ? "vùng nuôi" : "bè nuôi"}
      </p>
      <div
        className="flex gap-1 rounded-control border border-border bg-surface-subtle p-1"
        role="group"
        aria-label="Cách hiển thị danh sách"
      >
        <Button
          className="size-9 w-auto p-0"
          title="Dạng lưới"
          aria-label="Dạng lưới"
          variant={view === "grid" ? "primary" : "secondary"}
          aria-pressed={view === "grid"}
          onClick={() => onViewChange("grid")}
        >
          <InterfaceIcon name="grid" />
        </Button>
        <Button
          className="size-9 w-auto p-0"
          title="Dạng bảng"
          aria-label="Dạng bảng"
          variant={view === "table" ? "primary" : "secondary"}
          aria-pressed={view === "table"}
          onClick={() => onViewChange("table")}
        >
          <InterfaceIcon name="list" />
        </Button>
      </div>
    </div>
  );
}

/** The shared pager of the management screens: range and total, page size, first/previous/page box/next/last. */
export function ResourcePager({
  resource,
  page,
  pageNumber,
  loading,
  onPageSizeChange,
  onPage,
}: {
  resource: ResourceKey;
  page: ApiPage;
  pageNumber: number;
  loading: boolean;
  onPageSizeChange(size: number): void;
  onPage(page: number): void;
}) {
  return (
    <div className="mt-4">
      <ManagementPagination page={pageNumber} pageSize={page.pageSize} total={page.total} pageSizes={[10, 20, 50, 100]} unit={countNounFor(resource)}
        disabled={loading} onPage={onPage} onPageSize={onPageSizeChange} />
    </div>
  );
}
