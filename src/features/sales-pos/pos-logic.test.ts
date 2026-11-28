import { describe, expect, it } from "vitest";
import { cashSuggestions } from "./pos-logic";

describe("gợi ý tiền khách đưa (như màn bán hàng KiotViet)", () => {
  it("đúng số cần trả trước, rồi làm tròn lên các mệnh giá hay dùng, không lặp, tối đa 5", () => {
    expect(cashSuggestions(409_200)).toEqual([409_200, 410_000, 450_000, 500_000, 1_000_000]);
    expect(cashSuggestions(500_000)).toEqual([500_000, 1_000_000]);
  });
  it("hóa đơn lớn vẫn gợi ý số chẵn gần nhất để thu tiền nhanh", () => {
    expect(cashSuggestions(37_512_000)).toEqual([37_512_000, 37_520_000, 37_550_000, 37_600_000, 38_000_000]);
  });
  it("không còn phải trả thì không gợi ý", () => {
    expect(cashSuggestions(0)).toEqual([]);
    expect(cashSuggestions(-5)).toEqual([]);
  });
});
