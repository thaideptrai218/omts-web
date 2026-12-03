/** Nhãn loại nhật ký chăm sóc (mã của backend); mã lạ hiện là "Chăm sóc". */
const CARE: Readonly<Record<string, string>> = { FEEDING: "Cho ăn", CLEANING: "Vệ sinh bè, lồng", INSPECTION: "Kiểm tra bè", DISEASE: "Phòng, trị bệnh", REPAIR: "Sửa chữa bè", OTHER: "Chăm sóc" };
export const careLabel = (type: string) => CARE[type] ?? CARE.OTHER;

export const decimal = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** "6,9 – 8,2", hoặc một số khi bằng nhau. */
export function range(values: readonly number[]): string {
  const low = Math.min(...values), high = Math.max(...values);
  return low === high ? decimal(low) : `${decimal(low)} – ${decimal(high)}`;
}

export const raftSize = (length?: number | null, width?: number | null) => (length && width ? `${decimal(length)} × ${decimal(width)} m` : null);
