import { describe, expect, it } from "vitest";
import { canReadProducts } from "./product-permissions";

const held = (...pairs: [string, string][]) => pairs.map(([functionCode, action]) => ({ functionCode, action }));

describe("who opens the Sản phẩm catalogue", () => {
  it("opens for the Owner and for staff who view sales invoices, like the Accountant", () => {
    expect(canReadProducts({ subjectType: "CooperativeOwner" }, [])).toBe(true);
    expect(canReadProducts({ subjectType: "Staff" }, held(["SALES_INVOICES", "View"], ["SALES_INVOICES", "Export"]))).toBe(true);
  });
  it("stays closed to the Zone Manager, who only views disposals and harvest lots", () => {
    const zoneManager = held(["PRODUCT_DISPOSALS", "View"], ["PRODUCT_DISPOSALS", "Create"], ["HARVEST_LOTS", "View"], ["HARVESTS", "Create"], ["PURCHASE_RECEIPTS", "View"]);
    expect(canReadProducts({ subjectType: "Staff" }, zoneManager)).toBe(false);
  });
});
