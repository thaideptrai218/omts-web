import { z } from "zod";

// Hợp đồng GET api/public/provenance/{qrToken} (OMTS-222). Bỏ qua trường lạ, không bao giờ hiển thị trường ngoài danh sách này.
const text = z.string().max(2000);
const shortText = z.string().max(300);
const url = z.string().max(2048);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const messageParams = z.record(z.string(), z.unknown()).nullish();

const certificationSchema = z.object({
  name: shortText,
  number: shortText.nullish(),
  issuer: shortText.nullish(),
  expiryDate: isoDate.nullish(),
  state: z.enum(["Valid", "ExpiringSoon", "Expired"]),
  fileUrl: url.nullish(),
  // Đặt ở máy chủ web khi đổi tệp sang nguồn an toàn (backend không gửi): ảnh xem phóng to trong trang, PDF mở tab mới.
  fileKind: z.enum(["image", "pdf"]).nullish(),
});

const cooperativeSchema = z.object({
  fullName: shortText,
  shortName: shortText.nullish(),
  yearEstablished: z.number().int().min(1800).max(3000).nullish(),
  officeAddress: text.nullish(),
  phoneNumber: shortText.nullish(),
  email: shortText.nullish(),
  website: url.nullish(),
  socialLink: url.nullish(),
  logoUrl: url.nullish(),
  coverPhotoUrl: url.nullish(),
  introduction: z.string().max(10_000).nullish(),
  certifications: z.array(certificationSchema).max(50),
});

// Cách lô được nuôi (trang chi tiết): kích thước bè, vùng và những gì đã ghi trong vụ tới ngày thu hoạch. Không có số lượng, ghi chú hay tên người.
const photoList = z.array(url).max(20);
const farmSchema = z.object({
  zoneArea: z.number().min(0).max(1_000_000).nullish(),
  raftLengthM: z.number().min(0).max(10_000).nullish(),
  raftWidthM: z.number().min(0).max(10_000).nullish(),
  raftLaneCount: z.number().int().min(0).max(1000),
  lotLaneCount: z.number().int().min(0).max(1000),
  seedings: z.array(z.object({ date: isoDate, photoUrls: photoList })).max(100),
  care: z.array(z.object({ date: isoDate, type: shortText, photoUrls: photoList })).max(30),
  water: z.array(z.object({ date: isoDate, ph: z.number(), salinity: z.number(), temperature: z.number(), withinThreshold: z.boolean() })).max(30),
  nurseries: z.array(z.object({ startDate: isoDate, completedOn: isoDate.nullish(), photoUrls: photoList, code: shortText.nullish(), zoneName: shortText.nullish() })).max(30),
});

const originSchema = z.object({
  harvestDate: isoDate,
  raftCode: shortText,
  zoneName: shortText,
  map: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    source: z.enum(["Raft", "Zone"]),
  }).nullish(),
  seedings: z.array(z.object({
    seedingDate: isoDate, seedItemName: shortText, supplierName: shortText.nullish(),
    seedLotCode: shortText.nullish(), receivedDate: isoDate.nullish(), supplierTaxCode: shortText.nullish(), supplierAddress: text.nullish(),
    laneNumbers: z.array(z.number().int().min(0).max(1000)).max(1000).nullish(),
  })).max(100),
  // Phiếu cân của lô mà hóa đơn này bán: giờ hoàn thành cân là giờ giao cho thương lái.
  weighings: z.array(z.object({ sheetCode: shortText, weighedAt: z.string().max(40) })).max(100).nullish(),
  daysOfFarming: z.number().int().min(0).max(5000).nullish(),
  harvestPhotoUrls: z.array(url).max(50),
  raftPhotoUrls: z.array(url).max(50),
  farm: farmSchema.nullish(),
  // Ranh giới vùng nuôi đã lưu (GeoJSON FeatureCollection, chuỗi); đọc khoan dung ở trang, sai thì coi như không có.
  zoneBoundaryGeoJson: z.string().max(500_000).nullish(),
  // Địa danh của vùng nuôi như HTX đã nhập: xuất xứ của sản phẩm.
  zoneLocation: text.nullish(),
});

export const productDetailSchema = z.object({
  name: shortText,
  description: text.nullish(),
  sizeMinCm: z.number().min(0).max(100).nullish(),
  sizeMaxCm: z.number().min(0).max(100).nullish(),
  photoUrls: z.array(url).max(10),
});

const lotSchema = z.object({
  lotCode: shortText,
  products: z.array(shortText).max(100),
  originState: z.enum(["Published", "Withdrawn"]),
  withdrawalDate: isoDate.nullish(),
  message: text.nullish(),
  messageCode: shortText.nullish(),
  messageParams,
  origin: originSchema.nullish(),
});

export const provenancePageSchema = z.object({
  language: z.enum(["vi", "en"]),
  status: z.enum(["Ok", "NoLots", "Cancelled"]),
  message: text.nullish(),
  messageCode: shortText.nullish(),
  messageParams,
  invoice: z.object({ code: shortText, date: isoDate }).nullish(),
  cooperative: cooperativeSchema,
  lots: z.array(lotSchema).max(200),
  productDetails: z.array(productDetailSchema).max(100).nullish(),
});

export type ProvenancePage = z.infer<typeof provenancePageSchema>;
export type ProductDetail = z.infer<typeof productDetailSchema>;
export type ProvenanceLot = ProvenancePage["lots"][number];
export type ProvenanceCooperative = ProvenancePage["cooperative"];

/** Thân lỗi problem+json của backend: chỉ đọc `detail` (đã theo ngôn ngữ trang). */
export const problemSchema = z.object({ detail: text.nullish(), code: shortText.nullish() });
