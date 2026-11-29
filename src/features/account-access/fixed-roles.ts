import { ACCOUNTANT_ROLE, ZONE_MANAGER_ROLE, type UserAccount } from "./user-account-model";

/** The four fixed roles the Owner sees on "Quản lý người dùng". Their codes are UI keys: the backend only stores the two staff roles as zone-role pairs. */
export const OWNER_ROLE = "OWNER";
export const EMPLOYEE_ROLE = "EMPLOYEE";
export type FixedRoleCode = typeof OWNER_ROLE | typeof ZONE_MANAGER_ROLE | typeof ACCOUNTANT_ROLE | typeof EMPLOYEE_ROLE;

/** Where the permissions of a role come from: the Owner holds everything, the two staff roles have a matrix on the server, an employee has no staff permission at all. */
export type FixedRoleView = { code: FixedRoleCode; label: string; description: string; permissions: "all" | "matrix" | "none" };

export const fixedRoleViews: readonly FixedRoleView[] = [
  { code: OWNER_ROLE, label: "Chủ hợp tác xã", permissions: "all", description: "Có mọi quyền ở tất cả các vùng, kể cả những việc chỉ chủ mới làm được. Là tài khoản của người đứng đầu hợp tác xã." },
  { code: ZONE_MANAGER_ROLE, label: "Quản lý vùng", permissions: "matrix", description: "Làm việc hằng ngày ở các vùng được giao: phân công, chấm công, ươm giống, thả giống, thu hoạch và xem báo cáo của vùng. Một người có thể phụ trách nhiều vùng." },
  { code: ACCOUNTANT_ROLE, label: "Kế toán", permissions: "matrix", description: "Lo tiền, chứng từ, công nợ và báo cáo của cả hợp tác xã. Thường chỉ có một Kế toán và người này làm việc ở mọi vùng." },
  { code: EMPLOYEE_ROLE, label: "Nhân viên", permissions: "none", description: "Làm việc trên Zalo Mini App theo lịch được giao, đăng nhập bằng số điện thoại. Không có quyền quản lý trên trang web này." },
];

export const isOwnerAccount = (account: Pick<UserAccount, "subjectType">) => account.subjectType === "CooperativeOwner";

/** Whether the account holds the role: the Owner account, a zone-role pair, or (Nhân viên) a linked employee record that works in the Zalo Mini App. */
export function accountHoldsRole(account: Pick<UserAccount, "subjectType" | "pairs" | "employeeId">, code: string): boolean {
  if (code === OWNER_ROLE) return isOwnerAccount(account);
  if (code === EMPLOYEE_ROLE) return !!account.employeeId;
  return account.pairs.some((pair) => pair.role === code);
}

/** "Lan, Hải, Minh và 2 người khác"; empty when nobody holds the role. */
export function holderNames(accounts: readonly UserAccount[], code: string, limit = 3): string {
  const names = accounts.filter((account) => accountHoldsRole(account, code)).map((account) => account.displayName);
  return names.length > limit ? `${names.slice(0, limit).join(", ")} và ${names.length - limit} người khác` : names.join(", ");
}
