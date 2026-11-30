import { ApiPage } from "@/features/api-workspace/api-page";
import { AttendanceSheetScreen } from "@/features/attendance-sheet/attendance-sheet-screen";

export const instant = false;

export default function AttendanceSheetPage() {
  return <ApiPage api={<AttendanceSheetScreen />}><section><h1>Bảng chấm công</h1><p>Bảng chấm công sử dụng dữ liệu của hệ thống đang kết nối.</p></section></ApiPage>;
}
