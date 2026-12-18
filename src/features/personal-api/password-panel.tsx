"use client";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PasswordField } from "@/components/form/password-field";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { currentPasswordChangeSchema, type CurrentPasswordChangeFormValues } from "@/features/account-security/schemas/change-password-schema";
import { postAuth, withAuthLock } from "@/features/auth/api/api-auth-client";
import { isSrsMessageCode } from "@/shared/messages/backend-message-code";
import { formatMessage } from "@/shared/messages/message-catalog";
import { getPasswordRuleState } from "@/shared/security/password-policy";
import styles from "./account.module.css";

/**
 * "Đổi mật khẩu" of Tài khoản của tôi. The new password's rules tick as they are met; a wrong field is said under it,
 * a refusal of the whole change above the form, and success by a toast. When the server ends the session the page follows it.
 */
export function PasswordPanel() {
  const toast = useToast();
  const form = useForm<CurrentPasswordChangeFormValues>({ resolver: zodResolver(currentPasswordChangeSchema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });
  const [error, setError] = useState<string>();
  const [uncertain, setUncertain] = useState(false);
  const typed = useWatch({ control: form.control, name: "newPassword" }) ?? "";
  const rules = getPasswordRuleState(typed);
  const errors = form.formState.errors;

  return <>
    <header className={styles.head}><div><h1>Đổi mật khẩu</h1><p>Dùng mật khẩu bạn không dùng ở nơi khác. Mật khẩu mới có hiệu lực ngay.</p></div></header>
    <form noValidate className={`${styles.narrow} space-y-4`} onSubmit={form.handleSubmit(async (values) => {
      setError(undefined);
      const result = await withAuthLock(() => postAuth("password", values));
      if (result.destination) {
        form.reset();
        if (result.destination.startsWith("/login")) { window.location.replace(result.destination); return; }
        toast.notify({ tone: "success", title: "Đã đổi mật khẩu." });
        return;
      }
      if (result.status === "rejected" && (result.code === "MSG17" || result.code === "MSG-ACCOUNT-14")) form.setError("currentPassword", { message: "Mật khẩu hiện tại không đúng." }, { shouldFocus: true });
      else if (result.status === "rejected" && isSrsMessageCode(result.code)) setError(formatMessage({ code: result.code }));
      else if (result.status === "rejected" || result.status === "invalid-input") setError("Vui lòng kiểm tra mật khẩu mới và mật khẩu nhập lại.");
      else { form.reset(); setUncertain(true); setError("Chưa xác nhận được kết quả đổi mật khẩu. Hãy tải lại trang để kiểm tra trước khi thử lại."); }
    })}>
      {error && <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <PasswordField id="account-current-password" label="Mật khẩu hiện tại" autoComplete="current-password" required error={errors.currentPassword?.message} {...form.register("currentPassword")} />
      <PasswordField id="account-new-password" label="Mật khẩu mới" autoComplete="new-password" required error={errors.newPassword?.message} {...form.register("newPassword")} />
      <ul className={styles.rules} aria-label="Điều kiện mật khẩu mới">
        <li data-met={rules.hasMinimumLength}>Ít nhất 8 ký tự</li>
        <li data-met={rules.hasLetter}>Có chữ cái</li>
        <li data-met={rules.hasDigit}>Có chữ số</li>
      </ul>
      <PasswordField id="account-confirm-password" label="Nhập lại mật khẩu mới" autoComplete="new-password" required error={errors.confirmPassword?.message} {...form.register("confirmPassword")} />
      <div className="flex flex-wrap gap-3 pt-1">
        <Button type="submit" className="w-auto" isPending={form.formState.isSubmitting} disabled={uncertain}>Đổi mật khẩu</Button>
        {uncertain && <Button className="w-auto" variant="secondary" onClick={() => window.location.reload()}>Tải lại trang</Button>}
      </div>
    </form>
  </>;
}
