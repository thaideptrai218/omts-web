"use client";
import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { createWorkspaceRepository } from "@/features/api-workspace/workspace-repository";
import { loadOptions } from "@/features/operations/lookups";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { RolePermissionReadView } from "@/features/personal-api/role-read-view";
import type { FixedRoleView } from "./fixed-roles";

/** Permission matrix of one staff role, read from the server (role list, then the role itself). Read only: roles are fixed. */
function RoleMatrix({ code }: { code: string }) {
  const roles = useRemote(useCallback((signal: AbortSignal) => loadOptions("roles", signal), []));
  const roleId = roles.data?.find((role) => role.code === code)?.id;
  const detail = useRemote(useCallback((signal: AbortSignal) => roleId ? createWorkspaceRepository("roles").detail(roleId, signal) : Promise.resolve({ status: "error" as const, httpStatus: 0, uncertain: false }), [roleId]));
  return <div className="space-y-3">
    {roles.loading && <Skeleton />}
    <ErrorNotice error={roles.error} />{roles.error && <Button className="w-auto" variant="secondary" onClick={roles.reload}>Tải lại</Button>}
    {roles.data && !roleId && <ErrorNotice error="Chưa tìm thấy vai trò này." />}
    {roleId && detail.loading && <Skeleton />}
    {roleId && <ErrorNotice error={detail.error} />}
    {detail.data && <RolePermissionReadView record={detail.data} />}
  </div>;
}

/**
 * What a role may do, opened under its row on "Quản lý vai trò". The Owner holds every permission and an employee has no staff permission,
 * so those two are sentences; the two staff roles show the read-only matrix. No role can be created, edited or deleted.
 */
export function RolePermissionDetail({ role }: { role: FixedRoleView }) {
  return <section aria-label={`Quyền của ${role.label}`} className="space-y-3 p-4">
    <h2 className="text-base font-semibold">Quyền của {role.label}</h2>
    {role.permissions === "all" && <p className="rounded-control bg-surface-subtle p-3 text-sm">Chủ hợp tác xã có <strong>mọi quyền</strong> ở tất cả các vùng, nên không có bảng quyền riêng. Chỉ chủ mới làm được các việc như trả lời yêu cầu mua hàu và khiếu nại, sửa hoặc hủy hóa đơn bán, rút công bố truy xuất.</p>}
    {role.permissions === "none" && <p className="rounded-control bg-surface-subtle p-3 text-sm">Nhân viên làm việc trên <strong>Zalo Mini App</strong>, không có quyền quản lý nào trên trang web. Muốn người này quản lý vùng hoặc làm kế toán, hãy cấp thêm vai trò ở tab Tài khoản người dùng.</p>}
    {role.permissions === "matrix" && <RoleMatrix code={role.code} />}
  </section>;
}
