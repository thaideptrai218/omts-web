// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
const repository = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), upload: vi.fn(), remove: vi.fn(), uploadCover: vi.fn(), removeCover: vi.fn() }));
vi.mock("./repository", () => ({ createCooperativeRepository: () => repository }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { CooperativeApiEditor } from "./cooperative-screen";
import { cooperativeFixture } from "./fixtures";
import type { CooperativeView } from "./contracts";

const draw = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:picked"); URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ fillRect: vi.fn(), drawImage: draw } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["jpeg"], { type: "image/jpeg" })));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const mount = (record: CooperativeView = cooperativeFixture()) => render(<ToastProvider><CooperativeApiEditor initial={record} /></ToastProvider>);
function edit() { fireEvent.change(screen.getByLabelText("Tên hợp tác xã"), { target: { value: "Tên nháp của tôi" } }); }
const nameInput = () => screen.getByLabelText("Tên hợp tác xã") as HTMLInputElement;
const bar = () => screen.queryByRole("region", { name: "Thay đổi chưa lưu" });
const barButton = (name: string) => within(bar()!).getByRole("button", { name }) as HTMLButtonElement;
function pick(label: "Chọn ảnh bìa" | "Chọn logo", type = "image/png") {
  fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(["img"], "pic.png", { type })] } });
}
/** jsdom never loads images: report a 2000x1000 picture to the crop dialog. */
function finishLoad() {
  const picture = within(screen.getByRole("dialog")).getByRole("presentation", { hidden: true }) as HTMLImageElement;
  Object.defineProperty(picture, "naturalWidth", { value: 2000 }); Object.defineProperty(picture, "naturalHeight", { value: 1000 });
  fireEvent.load(picture);
}
const saveCrop = () => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Lưu ảnh" }));
function cropAndSave(label: "Chọn ảnh bìa" | "Chọn logo") { pick(label); finishLoad(); saveCrop(); }
async function confirm() { fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" })); }

describe("cooperative profile screen", () => {
  it("opens the crop dialog with the cover frame when a picture is picked and uploads only the cropped result", async () => {
    repository.uploadCover.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), coverPhotoUrl: "/api/cooperative/profile/cover-photo?version=new", rowVersion: "new" } });
    mount(); pick("Chọn ảnh bìa");
    expect(screen.getByRole("dialog", { name: "Cắt ảnh bìa" })).toBeTruthy();
    expect((within(screen.getByRole("dialog")).getByRole("button", { name: "Lưu ảnh" }) as HTMLButtonElement).disabled).toBe(true);
    expect(repository.uploadCover).not.toHaveBeenCalled();
    finishLoad(); saveCrop();
    await waitFor(() => expect(repository.uploadCover).toHaveBeenCalledTimes(1));
    const sent = repository.uploadCover.mock.calls[0][0] as File;
    expect(sent.type).toBe("image/jpeg"); expect(sent.name).toBe("cover.jpg");
    // A 2000x1000 picture in the 820:312 frame is cropped to 2000x761 and drawn at the 1640x624 output.
    expect(draw.mock.calls[0].slice(5)).toEqual([0, 0, 1640, 624]);
    await screen.findByText("Đã cập nhật ảnh bìa.");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("crops the logo in a round 1:1 frame and cancel uploads nothing", async () => {
    mount(); pick("Chọn logo");
    expect(screen.getByRole("dialog", { name: "Cắt ảnh đại diện" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Khung cắt ảnh" }).className).toContain("rounded-full");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hủy" }));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(repository.upload).not.toHaveBeenCalled();
    repository.upload.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), logoUrl: "/api/cooperative/profile/logo?version=new", rowVersion: "new" } });
    pick("Chọn logo"); finishLoad(); saveCrop();
    await waitFor(() => expect(repository.upload).toHaveBeenCalledTimes(1));
    expect(draw.mock.calls[0].slice(5)).toEqual([0, 0, 512, 512]);
  });
  it("refuses a file that is not png, jpeg or webp without opening the crop dialog", () => {
    mount(); pick("Chọn ảnh bìa", "application/pdf");
    expect(screen.queryByRole("dialog")).toBeNull(); expect(screen.getByRole("alert").textContent).toContain("PNG, JPEG hoặc WebP");
  });
  it("shows the save bar only while the form has unsaved changes", () => {
    mount(); expect(bar()).toBeNull();
    edit(); expect(bar()!.textContent).toContain("Bạn có thay đổi chưa lưu");
    fireEvent.change(nameInput(), { target: { value: cooperativeFixture().fullName } });
    expect(bar()).toBeNull();
  });
  it("saves straight from the bar with a toast and no preview dialog", async () => {
    repository.save.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), fullName: "Tên nháp của tôi", rowVersion: "new" } }); mount(); edit();
    fireEvent.click(screen.getByRole("button", { name: "Thêm ngành nghề" })); fireEvent.change(screen.getByLabelText("Ngành nghề 2"), { target: { value: "  Chế biến hàu  " } });
    fireEvent.click(barButton("Lưu hồ sơ"));
    await screen.findByText("Đã lưu hồ sơ hợp tác xã."); expect(screen.queryByRole("dialog")).toBeNull();
    expect(repository.save).toHaveBeenCalledTimes(1); expect(repository.save.mock.calls[0][0].businessLines).toEqual(["Nuôi hàu", "Chế biến hàu"]);
    expect(bar()).toBeNull();
  });
  it("validates before saving and focuses the first invalid field", async () => {
    mount({ ...cooperativeFixture(), taxCode: null, officeAddress: null, businessLines: [] }); edit(); fireEvent.click(barButton("Lưu hồ sơ"));
    expect(screen.getByLabelText("Mã số thuế").getAttribute("aria-invalid")).toBe("true"); expect(repository.save).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Mã số thuế")));
  });
  it("groups the fields into cards and keeps the public preview in its own tab", () => {
    mount();
    for (const title of ["Pháp lý", "Liên hệ", "Giới thiệu", "Ngành nghề kinh doanh"]) expect(screen.getByText(title)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Xem trước thông tin truy xuất" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Xem trước công khai" }));
    const preview = screen.getByRole("region", { name: "Xem trước thông tin truy xuất" });
    expect(preview.textContent).toContain(cooperativeFixture().phoneNumber); expect(preview.textContent).not.toContain(cooperativeFixture().taxCode);
    fireEvent.click(screen.getByRole("tab", { name: "Thông tin" })); expect(nameInput()).toBeTruthy();
  });
  it("summarises certificates with a link to manage them", () => {
    const certificate = { id: "6d0c7f0e-6b3e-4a53-9a5d-2f1a2c1e9a11", name: "VietGAP", number: null, issuer: null, expiryDate: "2027-01-01", state: "ExpiringSoon" as const, fileUrl: null, rowVersion: "1" };
    mount({ ...cooperativeFixture(), certifications: [certificate] });
    const card = within(screen.getByRole("complementary", { name: "Chứng nhận hợp tác xã" }));
    expect(card.getByText("Sắp hết hạn").parentElement!.textContent).toContain("1");
    expect(card.getByRole("link", { name: "Quản lý chứng nhận" }).getAttribute("href")).toBe("/cooperative/certifications");
  });
  it("keeps the name draft after a cover is saved and does not save the text", async () => {
    repository.uploadCover.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), coverPhotoUrl: "/api/cooperative/profile/cover-photo?version=new", rowVersion: "new" } });
    mount(); edit(); cropAndSave("Chọn ảnh bìa");
    await screen.findByText("Đã cập nhật ảnh bìa.");
    expect(nameInput().value).toBe("Tên nháp của tôi"); expect(repository.save).not.toHaveBeenCalled();
  });
  it("retains text drafts after a separately saved logo and uses the returned version", async () => {
    repository.upload.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), rowVersion: "new", logoUrl: "/api/cooperative/profile/logo?version=new" } }); repository.save.mockResolvedValue({ status: "success", data: cooperativeFixture() });
    mount(); edit(); cropAndSave("Chọn logo"); await screen.findByText("Đã cập nhật logo.");
    expect(nameInput().value).toBe("Tên nháp của tôi"); fireEvent.click(barButton("Lưu hồ sơ")); await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(1)); expect(repository.save.mock.calls[0][0].rowVersion).toBe("new");
  });
  it("requires comparison when a logo save observes an intervening text update", async () => {
    repository.upload.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), officeAddress: "Người khác sửa", rowVersion: "new" } }); mount(); edit(); cropAndSave("Chọn logo");
    await screen.findByText(/Bản ghi đã thay đổi/); expect(barButton("Lưu hồ sơ").disabled).toBe(true);
    expect(nameInput().value).toBe("Tên nháp của tôi"); expect(repository.save).not.toHaveBeenCalled();
  });
  it("confirms logo removal and preserves the draft", async () => {
    repository.remove.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), rowVersion: "new" } }); mount({ ...cooperativeFixture(), logoUrl: "/api/cooperative/profile/logo?version=old" }); edit();
    fireEvent.click(screen.getByRole("button", { name: "Đổi logo" })); fireEvent.click(screen.getByRole("menuitem", { name: "Xóa logo" }));
    expect(repository.remove).not.toHaveBeenCalled(); await confirm();
    await screen.findByText("Chưa có logo"); expect(nameInput().value).toBe("Tên nháp của tôi");
  });
  it("offers removing the cover only when one exists, behind a confirmation", async () => {
    repository.removeCover.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), rowVersion: "new" } });
    mount(); fireEvent.click(screen.getByRole("button", { name: "Đổi ảnh bìa" })); expect(screen.queryByRole("menuitem", { name: "Xóa ảnh bìa" })).toBeNull(); cleanup();
    mount({ ...cooperativeFixture(), coverPhotoUrl: "/api/cooperative/profile/cover-photo?version=old" });
    fireEvent.click(screen.getByRole("button", { name: "Đổi ảnh bìa" })); fireEvent.click(screen.getByRole("menuitem", { name: "Xóa ảnh bìa" }));
    expect(repository.removeCover).not.toHaveBeenCalled(); await confirm(); await waitFor(() => expect(repository.removeCover).toHaveBeenCalledTimes(1));
  });
  it("keeps a conflict draft until the user explicitly adopts a reviewed version", async () => {
    repository.save.mockResolvedValue({ status: "error", code: "MSG06", httpStatus: 409, uncertain: false }); repository.read.mockResolvedValue({ status: "success", data: { ...cooperativeFixture(), rowVersion: "new" } });
    mount(); edit(); fireEvent.click(barButton("Lưu hồ sơ")); fireEvent.click(await screen.findByRole("button", { name: "Tải dữ liệu mới để đối chiếu" })); await screen.findByText("Hồ sơ hiện tại trên hệ thống");
    expect(nameInput().value).toBe("Tên nháp của tôi"); expect(repository.save).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Đã đối chiếu, giữ bản nháp để sửa tiếp" })); fireEvent.click(barButton("Lưu hồ sơ")); await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(2)); expect(repository.save.mock.calls[1][0].rowVersion).toBe("new");
  });
  it("never replays an ambiguous write after a successful comparison read", async () => {
    repository.save.mockResolvedValue({ status: "error", httpStatus: 401, uncertain: true }); repository.read.mockResolvedValue({ status: "success", data: cooperativeFixture() });
    mount(); edit(); fireEvent.click(barButton("Lưu hồ sơ")); fireEvent.click(await screen.findByRole("button", { name: "Tải dữ liệu mới để đối chiếu" })); await screen.findByText("Hồ sơ hiện tại trên hệ thống");
    expect(screen.queryByRole("button", { name: "Đã đối chiếu, giữ bản nháp để sửa tiếp" })).toBeNull(); expect(barButton("Lưu hồ sơ").disabled).toBe(true); expect(repository.save).toHaveBeenCalledTimes(1);
  });
  it("does not submit twice while a save is pending", async () => {
    let finish!: (value: unknown) => void; repository.save.mockImplementation(() => new Promise((resolve) => { finish = resolve; })); mount(); edit();
    const button = barButton("Lưu hồ sơ"); fireEvent.click(button); fireEvent.click(button); expect(repository.save).toHaveBeenCalledTimes(1);
    finish({ status: "error", code: "MSG01", httpStatus: 400, uncertain: false }); await screen.findAllByRole("alert");
  });
  it("asks before discarding a draft, keeps it on cancel and drops it on confirm", async () => {
    mount(); edit(); fireEvent.click(barButton("Hủy thay đổi")); expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quay lại" })); expect(nameInput().value).toBe("Tên nháp của tôi"); expect(repository.save).not.toHaveBeenCalled();
    fireEvent.click(barButton("Hủy thay đổi")); await confirm();
    await waitFor(() => expect(nameInput().value).toBe(cooperativeFixture().fullName)); expect(bar()).toBeNull();
  });
});
