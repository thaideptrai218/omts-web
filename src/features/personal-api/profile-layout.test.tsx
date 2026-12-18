// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
const api = vi.hoisted(() => ({ profile: vi.fn(), notifications: vi.fn(), saveProfile: vi.fn(), savePush: vi.fn() }));
vi.mock("./repository", () => ({ createPersonalRepository: () => api }));
import { PersonalApiScreen } from "./profile-screen";
import { personalFixture } from "./fixtures";
afterEach(() => { cleanup(); vi.clearAllMocks(); window.history.replaceState(null, "", "/"); });

const catalog = { pushAllowedOnDevice: false, types: [
  { type: "WATER_ALERT", name: "Water alert", mandatory: true, push: true },
  { type: "WATER_MEASUREMENT_OVERDUE", name: "Water measurement reminder", mandatory: false, push: false },
  { type: "HARVEST_WEIGHING_REOPENED", name: "Weighing reopened", mandatory: false, push: false },
  { type: "SOMETHING_NEW", name: "Something brand new", mandatory: false, push: false },
] };

it("moves between the sections by address and keeps the profile draft", async () => {
  api.profile.mockResolvedValue({ status: "success", data: personalFixture() });
  api.notifications.mockResolvedValue({ status: "success", data: catalog });
  render(<PersonalApiScreen />);
  fireEvent.change(await screen.findByLabelText("Tên hiển thị"), { target: { value: "Tên đang sửa" } });
  fireEvent.click(screen.getByRole("link", { name: "Thông báo" }));
  expect(window.location.pathname).toBe("/account/notifications");
  await screen.findByText("Cảnh báo nước");
  fireEvent.click(screen.getByRole("link", { name: "Hồ sơ" }));
  expect(window.location.pathname).toBe("/account");
  expect((screen.getByLabelText("Tên hiển thị") as HTMLInputElement).value).toBe("Tên đang sửa");
  expect(api.saveProfile).not.toHaveBeenCalled();
});

it("lists notification types by group in Vietnamese only, with a lock on mandatory ones and a switch for the whole group", async () => {
  api.profile.mockResolvedValue({ status: "success", data: personalFixture() });
  api.notifications.mockResolvedValue({ status: "success", data: catalog });
  render(<PersonalApiScreen initialTab="notifications" />);
  const zone = await screen.findByRole("region", { name: "Vùng nuôi & môi trường nước" });
  expect(within(zone).getByText("Luôn bật")).toBeTruthy();
  expect(screen.getByRole("region", { name: "Bán hàng & thương lái" })).toBeTruthy();
  expect(screen.getByText("Thông báo khác")).toBeTruthy();
  for (const english of ["Water alert", "Weighing reopened", "Something brand new"]) expect(screen.queryByText(english)).toBeNull();
  fireEvent.click(within(zone).getByRole("switch", { name: "Bật cả nhóm Vùng nuôi & môi trường nước" }));
  expect((within(zone).getByRole("switch", { name: "Nhắc đo nước" }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByText("1 thay đổi chưa lưu.")).toBeTruthy();
});
