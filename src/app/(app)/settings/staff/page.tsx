import type { Metadata } from "next";
import { StaffSettingsScreen } from "@/features/staff-settings/staff-settings-screen";

export const metadata: Metadata = {
  title: "Thiết lập nhân viên",
};

export default function StaffSettingsPage() {
  return <StaffSettingsScreen />;
}
