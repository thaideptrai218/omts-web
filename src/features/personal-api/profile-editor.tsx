"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorNotice, Field, useMutation } from "@/features/operations/ui";
import type { VerificationView } from "@/features/verification-api/contracts";
import { createVerificationRepository } from "@/features/verification-api/repository";
import { VerificationPanel, verificationError } from "@/features/verification-api/verification-panel";
import { useOptionalToast } from "@/components/ui/toast-provider";
import { knownRoleNameLabel, subjectLabel } from "@/shared/presentation/actor-label";
import { updateProfileRequestSchema, type ProfileViewDto } from "./contracts";
import {
  ProfileContactsSection,
  ProfileGrantsSection,
  type ContactDialogRequest,
} from "./profile-contact-and-grant-sections";
import { contactFailureMessage, contactSavedNotice, retryableContactCodes } from "./profile-contact-messages";
import styles from "./account.module.css";
import { BlockedProfileReview, ContactReviewPanel } from "./profile-review-panels";
import { createPersonalRepository } from "./repository";

/**
 * Personal profile editor. The display name is saved directly; a new email/phone is verified first
 * (VerificationPanel) and only committed by "Lưu thay đổi", together with any name change.
 */
export function PersonalApiEditor({ initial }: { initial: ProfileViewDto }) {
  const repository = useMemo(() => createPersonalRepository(), []);
  const mutation = useMutation();
  const [record, setRecord] = useState(initial);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [fieldError, setFieldError] = useState<string>();
  const toast = useOptionalToast();
  // Success is confirmed by a toast.
  const success = (text: string) => toast?.notify({ tone: "success", title: text });
  const [latest, setLatest] = useState<ProfileViewDto>();
  const [discard, setDiscard] = useState(false);
  // Verified (or failed) contact change waiting for "Lưu thay đổi".
  const [contactFlow, setContactFlow] = useState<VerificationView>();
  const [contactDialog, setContactDialog] = useState<ContactDialogRequest>();
  const [contactBusy, setContactBusy] = useState(false);
  const [contactSaving, setContactSaving] = useState(false);
  const [contactError, setContactError] = useState<string>();
  // The contact save result is unknown; saving stays disabled until the profile is reloaded and compared.
  const [contactUncertain, setContactUncertain] = useState(false);
  // The contact was saved but no profile came back; reload before editing again.
  const [profileRefreshRequired, setProfileRefreshRequired] = useState(false);
  // Synchronous guard against overlapping save/discard runs.
  const saveLock = useRef(false);
  // False after unmount, so late async results are ignored.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const input = useRef<HTMLInputElement>(null);
  const nameDirty = displayName !== record.displayName;
  const dirty = nameDirty || !!contactFlow;
  const pending = mutation.pending || contactSaving || contactBusy;

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);

  /** Accepts a reviewed server profile, optionally keeping the display name being typed. */
  function adopt(next: ProfileViewDto, preserve: boolean) {
    setRecord(next);
    if (!preserve) setDisplayName(next.displayName);
    setLatest(undefined);
    setFieldError(undefined);
    mutation.reviewed();
  }

  /** Saves the name (if changed), then completes the verified contact change (if any). */
  async function saveChanges() {
    if (
      saveLock.current ||
      pending ||
      mutation.busy() ||
      mutation.blocked ||
      contactUncertain ||
      profileRefreshRequired ||
      !dirty
    )
      return;
    if (contactFlow && (contactFlow.phase !== "verified" || Date.parse(contactFlow.expiresAt) <= Date.now())) {
      setContactError("Liên hệ cần được xác minh lại trước khi lưu. Bản nháp vẫn được giữ.");
      return;
    }
    const values = updateProfileRequestSchema.safeParse({
      displayName: displayName.trim(),
      rowVersion: record.rowVersion,
    });
    if (!values.success) {
      setFieldError("Tên hiển thị là bắt buộc, tối đa 200 ký tự.");
      input.current?.focus();
      return;
    }
    setFieldError(undefined);
    setContactError(undefined);
    saveLock.current = true;
    let nameSaved = false;
    try {
      if (nameDirty) {
        const next = await mutation.run(() => repository.saveProfile(values.data.displayName, values.data.rowVersion));
        if (!next || !alive.current) return;
        setRecord(next);
        setDisplayName(next.displayName);
        nameSaved = true;
        success("Đã lưu tên hiển thị.");
      }
      if (contactFlow && alive.current) {
        setContactSaving(true);
        const result = await createVerificationRepository().execute({
          op: "complete",
          purpose: "contact",
          id: contactFlow.id,
        });
        if (!alive.current) return;
        if (result.status === "completed") {
          setContactFlow(undefined);
          if (result.profile) setRecord(result.profile);
          else setProfileRefreshRequired(true);
          success(contactSavedNotice(nameSaved, result));
        } else {
          setContactError(contactFailureMessage(nameSaved, result));
          if (result.uncertain) setContactUncertain(true);
          else if (!retryableContactCodes.includes(result.code ?? ""))
            setContactFlow({ ...contactFlow, phase: "code" });
        }
      }
    } finally {
      saveLock.current = false;
      if (alive.current) setContactSaving(false);
    }
  }

  /** Cancels a pending contact verification (expired ones may fail to cancel) and restores the saved name. */
  async function discardChanges() {
    if (saveLock.current) return;
    saveLock.current = true;
    try {
      if (contactFlow) {
        setContactSaving(true);
        const result = await createVerificationRepository().execute({
          op: "cancel",
          purpose: "contact",
          id: contactFlow.id,
        });
        if (!alive.current) return;
        if (result.status !== "cancelled" && !(Date.parse(contactFlow.expiresAt) <= Date.now() && !result.uncertain)) {
          setContactError(verificationError(result));
          return;
        }
      }
      setContactFlow(undefined);
      setDisplayName(record.displayName);
      setFieldError(undefined);
      setDiscard(false);
      setContactError(undefined);
    } finally {
      saveLock.current = false;
      if (alive.current) setContactSaving(false);
    }
  }

  const initials = (record.displayName || record.username).trim().split(/\s+/).slice(-2).map((word) => word[0]).join("").toLocaleUpperCase("vi");
  const roles = record.grants.length ? [...new Set(record.grants.map((grant) => knownRoleNameLabel(grant.role)))].join(" · ") : subjectLabel(record.subjectType);

  return (
    <div>
      <header className={styles.head}><div><h1>Hồ sơ</h1><p>Tên hiển thị, liên hệ và quyền truy cập của bạn.</p></div></header>
      <section className={styles.identity} aria-label="Thông tin tài khoản">
        <span className={styles.avatar} aria-hidden="true">{initials || "?"}</span>
        <div className="min-w-0">
          <strong>{record.displayName}</strong>
          <span>Tên đăng nhập: {record.username}</span>
        </div>
        <span className={`${styles.badge} ml-auto`}>{subjectLabel(record.subjectType)}</span>
      </section>
      <ErrorNotice error={mutation.error || contactError} />
      <form
        noValidate
        id="personal-profile-form"
        className={styles.group}
        onSubmit={async (event) => {
          event.preventDefault();
          await saveChanges();
        }}
      >
        <h2>Thông tin cá nhân</h2>
        <div className={styles.fieldRow}>
          <Field
            ref={input}
            label="Tên hiển thị"
            required
            autoComplete="name"
            disabled={pending || profileRefreshRequired}
            value={displayName}
            aria-invalid={!!fieldError}
            aria-describedby={fieldError ? "personal-name-error" : undefined}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          {fieldError && (
            <p className="mt-1 text-sm text-danger" id="personal-name-error">
              {fieldError}
            </p>
          )}
        </div>
      </form>
      <ProfileContactsSection
        record={record}
        pending={contactFlow}
        disabled={pending || contactUncertain || profileRefreshRequired}
        onRequestContact={setContactDialog}
      />
      <ProfileGrantsSection record={record} roles={roles} />
      {(contactUncertain || profileRefreshRequired) && (
        <ContactReviewPanel
          latest={latest}
          disabled={pending}
          canAcceptLatest={!contactUncertain}
          onLoad={async () => {
            const next = await mutation.run(() => repository.profile(), true);
            if (next && alive.current) setLatest(next);
          }}
          onAcceptLatest={(reviewed) => {
            setRecord(reviewed);
            setLatest(undefined);
            setProfileRefreshRequired(false);
          }}
        />
      )}
      {mutation.blocked && (
        <BlockedProfileReview
          latest={latest}
          pending={mutation.pending}
          uncertain={mutation.uncertain}
          onLoad={async () => {
            const next = await mutation.run(() => repository.profile(), true);
            if (next) setLatest(next);
          }}
          onAdopt={adopt}
        />
      )}
      {(dirty || pending) && (
        <div className={styles.saveBar} role="region" aria-label="Thay đổi chưa lưu">
          <p>{contactFlow && contactFlow.phase !== "verified" ? "Liên hệ mới cần xác minh lại trước khi lưu." : "Bạn có thay đổi chưa lưu."}</p>
          <div>
            <Button className="w-auto" variant="secondary" disabled={pending || !dirty} onClick={() => setDiscard(true)}>
              Hủy thay đổi
            </Button>
            <Button
              type="submit"
              form="personal-profile-form"
              className="w-auto"
              isPending={pending}
              disabled={
                !dirty ||
                mutation.blocked ||
                contactUncertain ||
                profileRefreshRequired ||
                (!!contactFlow && contactFlow.phase !== "verified")
              }
            >
              Lưu thay đổi
            </Button>
          </div>
        </div>
      )}
      {discard && (
        <Dialog
          open
          title="Bỏ thay đổi hồ sơ?"
          dismissible={!pending}
          onOpenChange={(open) => {
            if (!open && !pending) setDiscard(false);
          }}
        >
          <p>Tên hiển thị và liên hệ chưa lưu sẽ bị bỏ. Thông tin đã lưu trên hệ thống được giữ.</p>
          <ErrorNotice error={contactError} />
          <div className="mt-5 flex flex-wrap gap-3">
            <Button className="w-auto" isPending={contactSaving} disabled={pending} onClick={discardChanges}>
              Bỏ thay đổi
            </Button>
            <Button className="w-auto" variant="secondary" disabled={pending} onClick={() => setDiscard(false)}>
              Tiếp tục sửa
            </Button>
          </div>
        </Dialog>
      )}
      {contactDialog && (
        <Dialog
          open
          title="Xác minh liên hệ"
          dismissible={!contactBusy}
          onOpenChange={(open) => {
            if (!open && !contactBusy) setContactDialog(undefined);
          }}
        >
          <VerificationPanel
            purpose="contact"
            initialContact={contactDialog}
            onBusyChange={setContactBusy}
            onClose={() => setContactDialog(undefined)}
            onReady={(flow) => {
              setContactFlow(flow);
              setContactDialog(undefined);
              setContactError(undefined);
              success("Liên hệ đã xác minh. Bấm Lưu thay đổi để hoàn tất.");
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
