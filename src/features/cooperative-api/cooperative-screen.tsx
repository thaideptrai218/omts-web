"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { CollapsibleSection } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ManagementHeading, StatusPill } from "@/components/ui/management-page";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { Field, Note, ErrorNotice, Skeleton, useMutation, useRemote } from "@/features/operations/ui";
import { cooperativeFields, cooperativeInputSchema, cooperativeValues, type CooperativeInput, type CooperativeView } from "./contracts";
import { CooperativeImageHeader } from "./cooperative-image-header";
import { createCooperativeRepository } from "./repository";

export function CooperativeApiScreen() {
  const { identity } = useApiWorkspace();
  return identity.subjectType === "CooperativeOwner" ? <CooperativeLoader /> : <p role="alert">Bạn không có quyền xem hồ sơ này.</p>;
}
function CooperativeLoader() {
  const load = useCallback((signal: AbortSignal) => createCooperativeRepository().read(signal), []);
  const remote = useRemote(load);
  return <section className="mx-auto w-full min-w-0 max-w-6xl"><ManagementHeading title="Hồ sơ hợp tác xã" description="Thông tin pháp lý, liên hệ, hình ảnh và nội dung truy xuất của hợp tác xã." icon="settings" />
    {remote.loading && <Skeleton />}<ErrorNotice error={remote.error} />
    {!remote.loading && !remote.data && <Button className="mt-4 w-auto" onClick={remote.reload}>Tải lại hồ sơ</Button>}
    {remote.data && <CooperativeApiEditor initial={remote.data} />}
  </section>;
}
function PublicPreview({ values, record }: { values: CooperativeInput; record: CooperativeView }) {
  const [language, setLanguage] = useState<"vi" | "en">("vi");
  const certificates = (record.publicPreview?.certifications ?? record.certifications).filter(certificate => certificate.state !== "Expired");
  return <section aria-label="Xem trước thông tin truy xuất" className="min-w-0 space-y-3 rounded-card border border-border bg-surface-subtle p-4 break-words">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Xem trước thông tin truy xuất</h2><div className="flex gap-2" role="group" aria-label="Ngôn ngữ xem trước"><button type="button" className="rounded-control border border-border px-3 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-white" aria-pressed={language === "vi"} onClick={() => setLanguage("vi")}>Tiếng Việt</button><button type="button" className="rounded-control border border-border px-3 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-white" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>Tiếng Anh</button></div></div>
    {record.coverPhotoUrl && <Image unoptimized width={820} height={312} src={record.coverPhotoUrl} alt="Ảnh bìa hợp tác xã" className="aspect-[820/312] w-full rounded-control object-cover" />}
    <div className="flex items-center gap-3">{record.logoUrl && <Image unoptimized width={64} height={64} src={record.logoUrl} alt="Logo hợp tác xã" className="size-16 rounded-full object-cover" />}<div><h3 className="text-lg font-semibold">{values.fullName || "Tên hợp tác xã"}</h3><p className="text-sm text-text-muted">{values.shortName}{values.yearEstablished ? ` · Thành lập năm ${values.yearEstablished}` : ""}</p></div></div>
    <p className="text-sm">{values.officeAddress || "Địa chỉ trụ sở"}</p><p className="text-sm">{[values.phoneNumber, values.email, values.website, values.socialLink].filter(Boolean).join(" · ")}</p>
    <p className="whitespace-pre-wrap text-sm leading-6">{language === "en" ? values.introductionEn || values.introductionVi : values.introductionVi}</p>
    <div className="flex flex-wrap gap-2">{certificates.map(certificate => <StatusPill key={`${certificate.name}:${certificate.number}`} tone={certificate.state === "Valid" ? "success" : "neutral"}>{certificate.name} · {certificate.state === "Valid" ? "Còn hiệu lực" : "Sắp hết hạn"}</StatusPill>)}</div>
  </section>;
}
const requiredKeys: readonly string[] = ["fullName", "shortName", "taxCode", "officeAddress", "phoneNumber"];
const labelOf = (key: (typeof cooperativeFields)[number][0]) => cooperativeFields.find(([field]) => field === key)?.[1] ?? key;

function CertificationSummary({ record }: { record: CooperativeView }) {
  const expiring = record.certifications.filter(certificate => certificate.state === "ExpiringSoon").length;
  const expired = record.certifications.filter(certificate => certificate.state === "Expired").length;
  return <aside aria-label="Chứng nhận hợp tác xã" className="space-y-3 rounded-card border border-border bg-surface p-4">
    <h2 className="text-sm font-semibold">Chứng nhận</h2>
    <p className="text-3xl font-bold leading-none">{record.certifications.length}<span className="ml-2 text-sm font-normal text-text-muted">chứng nhận</span></p>
    <ul className="space-y-1 text-sm text-text-muted">
      <li className="flex justify-between gap-2"><span>Sắp hết hạn</span><StatusPill tone={expiring ? "warning" : "neutral"}>{expiring}</StatusPill></li>
      <li className="flex justify-between gap-2"><span>Đã hết hạn</span><StatusPill tone={expired ? "danger" : "neutral"}>{expired}</StatusPill></li>
    </ul>
    {!record.certifications.length && <p className="text-sm text-text-muted">Chưa có chứng nhận.</p>}
    <Link href="/cooperative/certifications" className="inline-block text-sm font-semibold text-primary underline underline-offset-4">Quản lý chứng nhận</Link>
  </aside>;
}

export function CooperativeApiEditor({ initial }: { initial: CooperativeView }) {
  const repository = useMemo(() => createCooperativeRepository(), []), mutation = useMutation(), { notify } = useToast(), confirmation = useActionDialog();
  const [record, setRecord] = useState(initial), [values, setValues] = useState(() => cooperativeValues(initial));
  const [errors, setErrors] = useState<Record<string, string>>({}), [tab, setTab] = useState<"info" | "preview">("info");
  const [latest, setLatest] = useState<CooperativeView>(), [needsReview, setNeedsReview] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(cooperativeValues(record));
  const blocked = mutation.blocked || needsReview;
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevent); return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);
  function valid() {
    const parsed = cooperativeInputSchema.safeParse(values);
    if (parsed.success) { setErrors({}); return parsed.data; }
    const next: Record<string, string> = {};
    for (const issue of parsed.error.issues) { const key = issue.path.join("."); next[key] ??= issue.message; }
    setErrors(next); setTab("info");
    setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
  }
  function adopt(next: CooperativeView, preserve: boolean) {
    setRecord(next); setValues(preserve ? { ...values, rowVersion: next.rowVersion } : cooperativeValues(next));
    setLatest(undefined); setNeedsReview(false); setErrors({}); mutation.reviewed();
  }
  function pictureSaved(next: CooperativeView, kind: "logo" | "cover") {
    // A versionless picture mutation may also observe someone else's profile update.
    // Do not silently authorize an old text draft with that newer rowVersion.
    if (dirty && JSON.stringify({ ...cooperativeValues(record), rowVersion: "" }) !== JSON.stringify({ ...cooperativeValues(next), rowVersion: "" })) {
      setRecord({ ...record, logoUrl: next.logoUrl, coverPhotoUrl: next.coverPhotoUrl }); setLatest(next); setNeedsReview(true);
    } else { setRecord(next); setValues(dirty ? { ...values, rowVersion: next.rowVersion } : cooperativeValues(next)); }
    notify({ tone: "success", title: `Đã cập nhật ${kind === "logo" ? "logo" : "ảnh bìa"}.`, description: dirty ? "Các thông tin đang nhập được giữ nguyên." : undefined });
  }
  async function changePicture(kind: "logo" | "cover", action: () => ReturnType<typeof repository.upload>) {
    if (blocked || mutation.busy()) return false;
    const next = await mutation.run(action);
    if (!next) return false;
    pictureSaved(next, kind); return true;
  }
  async function save() {
    if (mutation.busy() || blocked) return;
    const parsed = valid(); if (!parsed) return;
    const next = await mutation.run(() => repository.save(parsed));
    if (next) { setRecord(next); setValues(cooperativeValues(next)); notify({ tone: "success", title: "Đã lưu hồ sơ hợp tác xã." }); }
  }
  async function discard() {
    if (await confirmation.confirm("Bỏ thay đổi đang nhập? Các thông tin chưa lưu sẽ bị bỏ.")) { setValues(cooperativeValues(record)); setErrors({}); }
  }
  const text = (key: (typeof cooperativeFields)[number][0], className = "min-w-0") => <div key={key} className={className}>
    <Field label={labelOf(key)} required={requiredKeys.includes(key)} type={key === "email" ? "email" : ["website", "socialLink"].includes(key) ? "url" : "text"} inputMode={key === "phoneNumber" ? "tel" : key === "taxCode" ? "numeric" : undefined}
      value={values[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `coop-${key}-error` : undefined} onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
    {errors[key] && <p id={`coop-${key}-error`} className="mt-1 text-sm text-danger">{errors[key]}</p>}
  </div>;
  const tabClass = (active: boolean) => `-mb-px border-b-2 px-4 py-2 text-sm font-medium ${active ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"}`;
  return <div className="mt-4 space-y-4">
    {confirmation.dialog}
    <CooperativeImageHeader record={record} name={values.fullName} pending={mutation.pending} blocked={blocked} error={mutation.error}
      onUpload={(kind, file) => kind === "cover" ? changePicture("cover", () => repository.uploadCover(file)) : changePicture("logo", () => repository.upload(file))}
      onRemove={(kind) => kind === "cover" ? changePicture("cover", () => repository.removeCover()) : changePicture("logo", () => repository.remove())} />
    <ErrorNotice error={mutation.error || (needsReview ? "Bản ghi đã thay đổi. Hãy đối chiếu dữ liệu mới; bản nháp của bạn vẫn được giữ." : undefined)} />
    <div role="tablist" aria-label="Nội dung hồ sơ" className="flex gap-1 border-b border-border">
      <button type="button" role="tab" id="coop-tab-info" aria-selected={tab === "info"} aria-controls="coop-panel" className={tabClass(tab === "info")} onClick={() => setTab("info")}>Thông tin</button>
      <button type="button" role="tab" id="coop-tab-preview" aria-selected={tab === "preview"} aria-controls="coop-panel" className={tabClass(tab === "preview")} onClick={() => setTab("preview")}>Xem trước công khai</button>
    </div>
    <div id="coop-panel" role="tabpanel" aria-labelledby={tab === "info" ? "coop-tab-info" : "coop-tab-preview"}>
      {tab === "info"
        ? <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
          <form ref={formRef} noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <fieldset disabled={mutation.pending} className="min-w-0">
              <CollapsibleSection title="Pháp lý" description="Tên, mã số thuế và người đại diện theo giấy đăng ký.">
                {text("fullName", "col-span-full min-w-0")}{text("shortName")}{text("taxCode")}{text("legalRepresentative")}
                <div className="min-w-0"><Field label="Năm thành lập" type="number" min={1900} max={new Date().getFullYear()} step={1} value={values.yearEstablished ?? ""} aria-invalid={!!errors.yearEstablished} onChange={event => setValues({ ...values, yearEstablished: event.target.value ? Number(event.target.value) : null })} />{errors.yearEstablished && <p className="text-sm text-danger">Năm thành lập phải từ 1900 đến năm hiện tại.</p>}</div>
              </CollapsibleSection>
              <CollapsibleSection title="Liên hệ" description="Hiển thị trên trang truy xuất công khai.">
                {text("officeAddress", "col-span-full min-w-0")}{text("phoneNumber")}{text("email")}{text("website")}{text("socialLink")}
              </CollapsibleSection>
              <CollapsibleSection title="Giới thiệu" description="Đoạn giới thiệu ngắn bằng tiếng Việt và tiếng Anh." columns={1}>
                {(["introductionVi", "introductionEn"] as const).map(key => <div key={key}><Note label={key === "introductionVi" ? "Giới thiệu bằng tiếng Việt" : "Giới thiệu bằng tiếng Anh"} maxLength={4000} value={values[key]} aria-invalid={!!errors[key]} onChange={event => setValues({ ...values, [key]: event.target.value })} />{errors[key] && <p className="text-sm text-danger">{errors[key]}</p>}</div>)}
              </CollapsibleSection>
              <CollapsibleSection title="Ngành nghề kinh doanh" description="Mỗi dòng là một ngành nghề." columns={1}>
                {values.businessLines.map((line, index) => <div key={index} className="flex items-end gap-2"><div className="min-w-0 flex-1">
                  <Field label={`Ngành nghề ${index + 1}`} required value={line} aria-invalid={!!errors[`businessLines.${index}`]} aria-describedby={errors[`businessLines.${index}`] ? `coop-line-${index}` : undefined}
                    onChange={(event) => setValues({ ...values, businessLines: values.businessLines.map((value, i) => i === index ? event.target.value : value) })} />
                  {errors[`businessLines.${index}`] && <p id={`coop-line-${index}`} className="text-sm text-danger">{errors[`businessLines.${index}`]}</p>}
                </div><Button className="w-auto shrink-0" variant="secondary" aria-label={`Xóa ngành nghề ${index + 1}`} onClick={() => setValues({ ...values, businessLines: values.businessLines.filter((_, i) => i !== index) })}>Xóa</Button></div>)}
                {errors.businessLines && <p role="alert" className="text-sm text-danger">{errors.businessLines}</p>}
                <div><Button className="w-auto" variant="secondary" onClick={() => setValues({ ...values, businessLines: [...values.businessLines, ""] })}>Thêm ngành nghề</Button></div>
              </CollapsibleSection>
            </fieldset>
          </form>
          <CertificationSummary record={record} />
        </div>
        : <div className="space-y-3"><PublicPreview values={values} record={record} />
          <p className="text-sm text-text-muted">Các bản truy xuất đã công bố giữ thông tin tại lúc công bố. Thay đổi áp dụng cho lần công bố sau.</p></div>}
    </div>
    {blocked && <section className="space-y-4 rounded-card border border-border bg-surface p-4"><Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={async () => {
      const next = await mutation.run(() => repository.read(), true); if (next) setLatest(next);
    }}>Tải dữ liệu mới để đối chiếu</Button>
      {latest && <div className="space-y-3 break-words"><h2 className="font-semibold">Hồ sơ hiện tại trên hệ thống</h2>{cooperativeFields.map(([key, label]) => <p key={key}>{label}: {latest[key] || "—"}</p>)}<p>Năm thành lập: {latest.yearEstablished ?? "—"}</p><p className="whitespace-pre-wrap">Giới thiệu tiếng Việt: {latest.introductionVi || "—"}</p><p className="whitespace-pre-wrap">Giới thiệu tiếng Anh: {latest.introductionEn || "—"}</p><p>Ngành nghề: {latest.businessLines.join("; ") || "—"}</p>
        {!mutation.uncertain && <div className="flex flex-wrap gap-3"><Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={() => adopt(latest, true)}>Đã đối chiếu, giữ bản nháp để sửa tiếp</Button>
          <Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={() => adopt(latest, false)}>Dùng dữ liệu đã lưu</Button></div>}
        {mutation.uncertain && <p role="status">Chưa xác định được kết quả lượt ghi. Hãy đối chiếu và mở lại hồ sơ trước khi thực hiện lượt mới.</p>}
      </div>}
    </section>}
    {dirty && <div role="region" aria-label="Thay đổi chưa lưu" className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-lg">
      <p className="text-sm font-medium">Bạn có thay đổi chưa lưu</p>
      <div className="flex gap-3"><Button className="w-auto" variant="secondary" disabled={mutation.pending} onClick={() => void discard()}>Hủy thay đổi</Button>
        <Button className="w-auto" isPending={mutation.pending} disabled={blocked} onClick={() => void save()}>Lưu hồ sơ</Button></div>
    </div>}
  </div>;
}
