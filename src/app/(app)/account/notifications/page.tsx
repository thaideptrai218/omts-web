import { PersonalApiScreen } from "@/features/personal-api/profile-screen";
import { ApiPage } from "@/features/api-workspace/api-page";
export const instant = false;
export default function AccountNotificationsPage() {
  return <ApiPage api={<PersonalApiScreen initialTab="notifications" />}><p>Tùy chọn thông báo chỉ có khi hệ thống chạy với máy chủ thật.</p></ApiPage>;
}
