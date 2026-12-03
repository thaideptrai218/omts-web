import type { GuideStep } from "./screen-guide";

/*
 * Guides of the screens that do not mount their own ScreenGuide, by exact path. A step whose target is not on the screen is left out
 * when the guide opens, so an account without a permission is not told about a button it does not have.
 */

const search: GuideStep = { title: "Tìm nhanh", text: "Gõ vào ô tìm kiếm theo gợi ý ghi trong ô, danh sách lọc theo chữ bạn gõ.", target: "main input[placeholder^='Theo'], main input[placeholder^='Tìm']" };
const filters: GuideStep = { title: "Bộ lọc", text: "Chọn điều kiện ở khung lọc để thu hẹp danh sách. Bấm Đặt lại để về như ban đầu.", target: "text:Đặt lại" };
const exportFile: GuideStep = { title: "Xuất file", text: "Tải danh sách đang xem ra file để lưu hoặc in.", target: "text:Xuất file" };
const importFile: GuideStep = { title: "Import file", text: "Thêm nhiều dòng cùng lúc từ file thay vì nhập từng dòng.", target: "text:Import file" };

const create = (button: string, text: string): GuideStep => ({ title: button.replace(/^\+ /, ""), text, target: `text:${button}` });
const rows = (text: string): GuideStep => ({ title: "Xem chi tiết", text, target: "main table" });

/** A list screen: what it is for, the create button, finding, the table, then the file actions. */
const list = (title: string, about: string, parts: { add?: GuideStep; open?: string; more?: readonly GuideStep[] }): readonly GuideStep[] => [
  { title, text: about, target: "main h1" },
  ...(parts.add ? [parts.add] : []),
  search,
  filters,
  ...(parts.open ? [rows(parts.open)] : []),
  ...(parts.more ?? []),
];

const report = (title: string, about: string): readonly GuideStep[] => [
  { title, text: about, target: "main h1" },
  { title: "Chọn kỳ và điều kiện", text: "Chọn thời gian và điều kiện ở khung lọc trước khi đọc số liệu. Bấm Đặt lại để về mặc định.", target: "text:Đặt lại" },
  { title: "Xem báo cáo khác", text: "Chuyển nhanh sang báo cáo khác mà không cần mở lại menu.", target: "text:Xem báo cáo" },
  { title: "Tải về", text: "Tải số liệu đang xem ra file.", target: "text:Xuất file" },
];

export const routeGuides: Readonly<Record<string, readonly GuideStep[]>> = {
  "/dashboard": [
    { title: "Tổng quan", text: "Số liệu chính của hợp tác xã trong tháng: doanh thu, hàng bán chạy và khách mua nhiều.", target: "main h1" },
    { title: "Việc chờ duyệt", text: "Những việc đang chờ bạn xử lý. Bấm vào một dòng để đi tới đúng chỗ.", target: "text:Chờ chủ duyệt" },
    { title: "Chất lượng nước", text: "Vùng hoặc bè cần theo dõi nước, gồm cả nơi chưa có lần đo nào.", target: "text:Chất lượng nước" },
    { title: "Hoạt động gần đây", text: "Ai vừa làm gì trong hệ thống.", target: "text:Hoạt động gần đây" },
  ],
  "/farming/harvest-plans": list("Kế hoạch thu hoạch", "Lập và theo dõi kế hoạch thu hoạch theo vùng, bè và lồng.", {
    add: create("Lập kế hoạch", "Tạo kế hoạch mới: chọn thời gian, bè, lồng và người làm."), open: "Bấm một dòng để xem số lồng dự kiến, đã thu và trạng thái của kế hoạch." }),
  "/workspace/zones": list("Vùng nuôi", "Danh sách vùng nuôi, diện tích và hồ sơ giấy phép của từng vùng.", {
    add: create("Thêm vùng nuôi", "Khai báo vùng mới: tên, vị trí, diện tích."), open: "Bấm một dòng để xem hồ sơ vùng và giấy phép.", more: [{ title: "Bản đồ", text: "Xem vị trí các vùng trên bản đồ.", target: "text:Bản đồ" }] }),
  "/workspace/rafts": list("Bè nuôi", "Các bè theo từng vùng, số làn và chu kỳ đang nuôi.", { open: "Bấm một dòng để xem làn, chu kỳ nuôi và lịch sử thả, thu của bè." }),
  "/farming/nursery": list("Ươm giống", "Theo dõi các đợt ươm: số vào ươm, sống sót, đã thả và còn lại.", {
    add: create("+ Bắt đầu ươm", "Mở đợt ươm mới từ một lô giống còn hàng."), open: "Bấm một dòng để xem diễn biến của đợt ươm." }),
  "/farming/seeding": list("Thả giống", "Mỗi bè một dòng: mở bè để xem và ghi các lần thả giống của chu kỳ đang nuôi.", { open: "Bấm một dòng để ghi lần thả giống hoặc xem tiến độ từng làn." }),
  "/farming/harvest-lots": list("Lô thu hoạch", "Mỗi lần thu hoạch là một lô: kg cân, đã bán, còn lại và hao hụt.", {
    open: "Bấm một dòng để xem chi tiết lô, cân lô và truy xuất nguồn gốc.", more: [exportFile] }),
  "/farming/seed-lots": list("Lô giống", "Giống đã nhập theo từng lô, đã dùng bao nhiêu và thu được bao nhiêu.", { open: "Bấm một dòng để xem lô giống đã đi vào đâu.", more: [exportFile] }),
  "/operations/water": [
    { title: "Chất lượng nước", text: "Ghi và theo dõi pH, độ mặn, nhiệt độ của từng bè.", target: "main h1" },
    { title: "Thêm phép đo", text: "Nhập một lần đo mới cho bè.", target: "text:Thêm phép đo" },
    { title: "Ngưỡng cảnh báo", text: "Giới hạn của từng chỉ số. Số đo vượt ngưỡng sẽ được cảnh báo.", target: "text:Ngưỡng cảnh báo" },
    { title: "Tải về", text: "Tải số liệu đo ra file.", target: "text:Xuất file" },
  ],
  "/farming/logs": list("Nhật ký chăm sóc", "Việc chăm sóc đã làm trên từng bè, kèm ảnh và người ghi.", { add: create("Ghi nhật ký", "Ghi một việc chăm sóc mới cho bè.") }),
  "/sales/products": list("Sản phẩm", "Danh mục hàu bán ra: giá bán và lượng còn lại.", {
    add: create("Tạo mới", "Thêm sản phẩm: tên, nhóm, giá bán."), open: "Bấm một dòng để xem hoặc sửa sản phẩm.", more: [importFile, exportFile] }),
  "/sales/disposals": list("Xuất hủy hàu", "Ghi hàu phải bỏ để số còn lại của lô được trừ đúng.", { add: create("Tạo mới", "Lập phiếu xuất hủy: chọn lô, số kg và lý do."), more: [exportFile] }),
  "/inputs/seeds": list("Giống", "Danh mục giống, giá vốn và lượng còn lại.", { add: create("Tạo mới", "Thêm một loại giống vào danh mục."), open: "Bấm một dòng để xem chi tiết loại giống.", more: [exportFile] }),
  "/inputs/supplies": list("Vật tư", "Danh mục vật tư, giá vốn, thuế mua vào và lượng còn lại.", {
    add: create("Tạo mới", "Thêm một vật tư vào danh mục."), open: "Bấm một dòng để xem chi tiết vật tư.", more: [importFile, exportFile] }),
  "/inputs/uses": list("Xuất dùng", "Phiếu lấy vật tư ra dùng cho vùng, bè.", { add: create("Tạo mới", "Lập phiếu xuất dùng: người nhận, nơi dùng và vật tư."), open: "Bấm một dòng để xem phiếu.", more: [exportFile] }),
  "/inputs/disposals": list("Xuất hủy vật tư", "Phiếu bỏ vật tư hỏng hoặc hết dùng được.", { add: create("Tạo mới", "Lập phiếu xuất hủy kèm lý do."), more: [exportFile] }),
  "/sales/orders": list("Đặt hàng", "Đơn khách đặt: ngày hẹn lấy, tiền đã trả và hóa đơn đã lập.", {
    add: create("Đặt hàng", "Tạo đơn đặt hàng mới cho khách."), open: "Bấm một dòng để xem đơn và làm bước tiếp theo.",
    more: [{ title: "Yêu cầu mua", text: "Yêu cầu mua do thương lái gửi, đang chờ trả lời.", target: "text:Yêu cầu mua" }, exportFile] }),
  "/operations/sales-invoice-list": list("Hóa đơn bán", "Các hóa đơn đã lập, tình trạng thu tiền và gửi cho khách.", {
    open: "Bấm một dòng để xem hóa đơn, thu tiền, trả hàng hoặc gửi lại.", more: [{ title: "Khiếu nại", text: "Khiếu nại chất lượng của khách.", target: "text:Khiếu nại" }, exportFile] }),
  "/operations/seed-receipts": list("Nhập giống", "Phiếu mua giống từ nhà cung cấp. Mỗi phiếu tạo ra lô giống.", { add: create("Nhập giống", "Lập phiếu nhập: nhà cung cấp, giống, số lượng, giá."), open: "Bấm một dòng để xem phiếu và tiền đã trả.", more: [exportFile] }),
  "/operations/supply-receipts": list("Nhập vật tư", "Phiếu mua vật tư từ nhà cung cấp.", { add: create("Nhập vật tư", "Lập phiếu nhập: nhà cung cấp, vật tư, số lượng, giá."), open: "Bấm một dòng để xem phiếu và tiền đã trả.", more: [exportFile] }),
  "/operations/seed-returns": list("Trả giống nhập", "Phiếu trả giống lại cho nhà cung cấp.", { add: create("Trả giống nhập", "Lập phiếu trả giống."), more: [exportFile] }),
  "/operations/supply-returns": list("Trả vật tư nhập", "Phiếu trả vật tư lại cho nhà cung cấp.", { add: create("Trả vật tư nhập", "Lập phiếu trả vật tư."), open: "Bấm một dòng để xem phiếu trả.", more: [exportFile] }),
  "/workspace/customers": list("Khách hàng", "Hồ sơ khách, công nợ hiện tại và tổng tiền đã mua.", {
    add: create("Khách hàng", "Thêm khách hàng mới."), open: "Bấm một dòng để xem lịch sử mua, công nợ và thu tiền của khách.",
    more: [{ title: "Yêu cầu đăng ký", text: "Thương lái xin tài khoản, chờ bạn duyệt.", target: "text:Yêu cầu đăng ký" }, importFile, exportFile] }),
  "/workspace/suppliers": list("Nhà cung cấp", "Nơi mua giống và vật tư, tổng mua và nợ hiện tại.", {
    add: create("Thêm nhà cung cấp", "Khai báo nhà cung cấp mới."), open: "Bấm một dòng để xem lịch sử mua và trả tiền.", more: [importFile, exportFile] }),
  "/operations/payroll": list("Bảng lương", "Bảng tính lương theo kỳ: tổng lương, đã trả và còn phải trả.", { add: create("Bảng tính lương", "Tạo bảng lương cho một kỳ làm việc."), open: "Bấm một dòng để xem lương từng người và trả lương.", more: [exportFile] }),
  "/operations/cash-book": list("Sổ quỹ", "Mọi khoản thu, chi và số dư quỹ.", {
    add: create("Phiếu thu", "Ghi một khoản tiền thu vào."), open: "Bấm một dòng để xem phiếu.", more: [create("Phiếu chi", "Ghi một khoản tiền chi ra."), exportFile] }),
  "/operations/sales-report": report("Báo cáo bán hàng", "Doanh thu thuần theo thời gian, vùng, sản phẩm hoặc khách."),
  "/operations/end-of-day-report": report("Báo cáo cuối ngày", "Tổng hợp bán hàng, thu chi và hàng hóa trong ngày."),
  "/operations/financial-report": report("Báo cáo tài chính", "Doanh thu thuần, lợi nhuận và kết quả kinh doanh theo kỳ."),
  "/operations/lot-tracing": [
    { title: "Truy xuất lô hàng", text: "Tìm xem một lô hàu đến từ đâu và đã bán cho ai.", target: "main h1" },
    { title: "Nhập mã", text: "Chọn loại mã rồi nhập mã cần tra.", target: "main input[placeholder^='Ví dụ']" },
    { title: "Truy xuất", text: "Bấm để xem chuỗi nguồn gốc của mã đó.", target: "text:Truy xuất" },
  ],
  "/notifications": [
    { title: "Thông báo", text: "Mọi thông báo gửi cho bạn, mới nhất ở trên.", target: "main h1" },
    { title: "Lọc chưa đọc", text: "Chỉ xem những thông báo chưa đọc.", target: "text:Chưa đọc" },
    { title: "Đánh dấu đã đọc", text: "Đánh dấu toàn bộ là đã đọc.", target: "text:Đánh dấu tất cả đã đọc" },
  ],
};
