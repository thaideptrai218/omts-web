"use client";
import type { VerificationView } from "@/features/verification-api/contracts";
import { knownRoleNameLabel } from "@/shared/presentation/actor-label";
import type { ProfileViewDto } from "./contracts";
import styles from "./account.module.css";

export type ContactDialogRequest = { channel: "Email" | "Sms"; target: string };

/**
 * Saved email/phone, each on one row with its verification state and its action. An unverified existing value is
 * prefilled for verification; a verified one starts a change with an empty target. A verified change waiting for
 * "Lưu thay đổi" is shown under the rows.
 */
export function ProfileContactsSection({
  record,
  pending,
  disabled,
  onRequestContact,
}: {
  record: ProfileViewDto;
  pending?: VerificationView;
  disabled: boolean;
  onRequestContact(request: ContactDialogRequest): void;
}) {
  const rows = [
    { channel: "Sms" as const, label: "Số điện thoại", value: record.phoneNumber, verified: record.phoneVerified, noun: "số điện thoại" },
    { channel: "Email" as const, label: "Email", value: record.email, verified: record.emailVerified, noun: "email" },
  ];
  return (
    <section className={styles.group} aria-label="Thông tin liên hệ">
      <h2>Liên hệ</h2>
      <p className={styles.groupHint}>Mã xác minh được gửi tới liên hệ mới trước khi lưu.</p>
      <dl className={styles.rows}>
        {rows.map((row) => (
          <div key={row.channel} className={styles.row}>
            <dt>{row.label}</dt>
            <dd>
              <span>{row.value || "Chưa có"}</span>
              {row.value && (
                <span className={`${styles.badge} ${row.verified ? "" : styles.badgeWarn}`}>{row.verified ? "Đã xác minh" : "Chưa xác minh"}</span>
              )}
            </dd>
            <dd>
              <button
                type="button"
                className={styles.linkButton}
                disabled={disabled}
                onClick={() => onRequestContact({ channel: row.channel, target: row.verified ? "" : (row.value ?? "") })}
              >
                {row.value && !row.verified ? `Xác minh ${row.noun}` : row.value ? `Đổi ${row.noun}` : `Thêm ${row.noun}`}
              </button>
            </dd>
          </div>
        ))}
      </dl>
      {pending && (
        <p className={styles.pending}>
          {pending.channel === "Email" ? "Email" : "Số điện thoại"} mới: {pending.maskedTarget} ·{" "}
          {pending.phase === "verified" ? "đã xác minh, chờ Lưu thay đổi" : "cần xác minh lại, bản nháp được giữ"}
        </p>
      )}
    </section>
  );
}

/** Effective role/zone grants of the signed-in account (read-only). */
export function ProfileGrantsSection({ record, roles }: { record: ProfileViewDto; roles: string }) {
  return (
    <section className={styles.group} aria-label="Vai trò và vùng được cấp">
      <h2>Quyền truy cập</h2>
      <p className={styles.groupHint}>Chỉ Chủ nhiệm HTX thay đổi được vai trò và vùng của bạn.</p>
      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt>Vai trò</dt>
          <dd>{roles}</dd>
        </div>
        <div className={styles.row}>
          <dt>Vùng được cấp</dt>
          <dd>
            {record.grants.length
              ? record.grants.map((grant, index) => (
                <span key={`${grant.role}:${grant.zoneId}:${index}`} className={`${styles.badge} ${styles.badgeMuted}`}>
                  {grant.allZones ? "Tất cả vùng" : grant.zoneName || "Vùng chưa có tên"}
                  {record.grants.some((other) => other.role !== grant.role) ? ` · ${knownRoleNameLabel(grant.role)}` : ""}
                </span>
              ))
              : record.subjectType === "CooperativeOwner"
                ? "Tất cả vùng của hợp tác xã"
                : "Chưa được cấp vùng nào"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
