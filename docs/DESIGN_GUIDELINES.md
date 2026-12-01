# OMTS Web: Design Guidelines

Quy tắc UX/UI đã được người dùng xác nhận (09/11/2026). Module mẫu đầu tiên: Nhà cung cấp.
KiotViet là tham chiếu bố cục; không dùng logo, tên hoặc nội dung của họ.

## 1. Màn hình quản lý (danh sách + bộ lọc)

Áp dụng cho mọi màn tác vụ quản lý.

### 1.1 Khung trang

- Desktop: toàn trang nằm gọn trong 1 viewport. **Chỉ danh sách cuộn**; header app, hàng công cụ, cột lọc và tiêu đề bảng đứng yên.
- Padding của vùng main nhỏ: phía trên gọn, phía dưới chỉ chừa một khoảng rất nhỏ cách đáy.
- Ưu tiên diện tích cho danh sách: ô tìm kiếm và các nút trên hàng công cụ phải thấp, gọn.
- Bảng rộng hơn khung thì có thanh cuộn ngang.
- Màu sắc và style lấy từ tông chính của web (design token), không lấy từ ảnh mẫu hay wireframe.
- Cột lọc dài hơn màn hình thì cuộn riêng trong cột.
- Màn hẹp (≤ 900px): bỏ khóa 1 viewport, cột lọc thành panel trượt, phải dùng được ở 360px và 1024px.

### 1.2 Hàng công cụ (hàng đầu tiên), trái sang phải

1. Icon + tên chức năng. **Không có câu mô tả** vì người dùng thường xuyên đã biết chức năng.
2. Ô tìm kiếm. Mép trái thẳng hàng với mép trái danh sách khi cột lọc đang mở.
3. Nút `+ Thêm <đối tượng>`.
4. Import file.
5. Xuất file.
6. Nút chọn trường hiển thị (danh sách cột có checkbox, nhớ theo trình duyệt).
7. Icon `?` mở trang hướng dẫn. Vô hiệu cho tới khi có link.

Nút nào người dùng không có quyền thì ẩn.

Import/Export chỉ xuất hiện khi backend hỗ trợ.

### 1.3 Cột lọc (bên trái)

- Mục đầu tiên là **nhóm phân loại** của chức năng (ví dụ Nhà cung cấp: Giống, Vật tư, Khác).
- Sau đó là các trường lọc riêng, theo dữ liệu thực của chức năng.
- Không đặt bộ lọc cho dữ liệu người dùng không có quyền xem.
- Tiết kiệm chiều dọc: trên 5 phương án hoặc danh sách có thể tăng trong tương lai thì dùng **select**; ít và cố định thì dùng **pills xếp ngang**.
- Lọc khoảng số dùng component riêng: nhãn `Từ`/`Đến` luôn hiện, không dùng placeholder làm nhãn.
- Ô nhập một ngày dùng bộ chọn thống nhất qua `Field type="date"` (hoặc `DatePickerField`). Giá trị có giờ (backend lưu `DateTimeOffset`: thời gian lập phiếu, thanh toán, cân, đo, hẹn lấy hàng...) dùng `type="datetime-local"` / `withTime`: cùng lịch, thêm chọn Giờ và Phút 24h, nút `Bây giờ`, giá trị `YYYY-MM-DDTHH:mm` giờ Việt Nam. Giá trị chỉ là ngày (`DateOnly`: ngày bắt đầu, ngày sinh, ngày thả giống...) giữ `type="date"`.
- Màn một vùng không có cột lọc (ví dụ Theo dõi chất lượng nước) bỏ cột lọc: chọn vùng ở hàng công cụ, bộ lọc nằm thành một hàng mỏng trên danh sách, thời gian dùng `TimeRangeMenu` (một nút mở mốc nhanh và "Tùy chỉnh", cùng quy tắc dưới đây).
- Lọc thời gian không dùng hai ô Từ ngày/Đến ngày. Gồm hai lựa chọn: (1) một ô mở bảng mốc nhanh theo ngày, tuần, tháng, quý, năm và Toàn thời gian; (2) "Tùy chỉnh" mở lịch hai tháng chọn một khoảng, có dòng `Từ ngày – Đến ngày`, nút `Hôm nay`, `Bỏ qua`, `Áp dụng`.

### 1.4 Đóng/mở cột lọc

- Hover cột lọc: hiện nút `<` ở **giữa mép phải** cột để đóng. Thiết bị cảm ứng không có hover nên nút luôn hiện.
- Khi đóng: danh sách giãn sát trái, nút đổi thành `>` ở **giữa mép trái** danh sách, title "Hiện bộ lọc".
- Ô tìm kiếm giữ nguyên vị trí khi đóng cột lọc để hàng công cụ không nhảy.
- Trạng thái đóng/mở được nhớ theo trình duyệt.
- Nút phải có tên truy cập được và dùng được bằng bàn phím.

### 1.5 Danh sách

- Ô chọn từng dòng, ô chọn tất cả, thanh **bulk action** tùy chức năng xuất hiện khi có dòng được chọn.
- Tiêu đề cột bấm được để sắp xếp tăng/giảm, có icon cho biết cột đang sắp xếp và chiều. Sắp xếp phải chạy trên **toàn bộ dữ liệu** (server), không chỉ trang hiện tại.
- **Tuyệt đối không đặt nút thao tác trên dòng chưa mở.**

### 1.6 Mở dòng

- Bấm dòng để mở chi tiết; mỗi lúc chỉ mở một dòng. Bấm ô chọn không mở dòng.
- Mỗi màn chọn một cách bố trí chi tiết bằng prop `detailLayout` của `ManagementLayout` (chi tiết luôn render qua `DetailRow`):
  - `"split"`: chia đôi màn, chi tiết nằm ở khung bên phải; danh sách chỉ giữ ô chọn, chevron, cột định danh (phải là cột đầu) và cột cuối; bộ lọc tạm ẩn. Màn hẹp (≤900px) chi tiết phủ toàn màn.
  - `"inline"` (mặc định): chi tiết xổ xuống ngay dưới dòng được bấm, danh sách giữ đủ cột. Hợp với màn có ít cột hoặc cần so sánh với các dòng khác.
  - `detailLayout` chỉ là lựa chọn ban đầu. Người dùng đổi bằng nút ▤/◫ cuối thanh công cụ (ẩn ở màn ≤900px); lựa chọn lưu theo từng màn trên trình duyệt (`localStorage` key `omts-detail-layout-<storageKey>`).
- Nội dung mở ra giữ đúng chiều rộng khung nhìn, không giãn theo số cột đang hiển thị của bảng.
- Bên trong có **subtab**. Mỗi subtab có bộ action riêng, đặt ở chân subtab đó.
- Chân subtab chia hai bên. **Bên trái**: action phụ như Xóa, Hủy, Xuất file, kiểu không nền (chữ + icon). **Bên phải**: action chính như Chỉnh sửa, Thanh toán dùng màu chủ đạo; action trạng thái như Ngừng hoạt động dùng nút viền.
- Action phá hủy/đổi trạng thái có xác nhận.
- Nút chỉ cao vừa đủ chữ/icon cộng padding (desktop khoảng 30px). Ô tìm kiếm có icon kính lúp.
- **Lịch sử thay đổi của một bản ghi** (lô thu hoạch, thả giống, vật tư, nhật ký, vụ nuôi, đợt ươm) là một bảng như subtab Nhập – xuất của Vật tư, không xếp thẻ: `HistoryTable` (`src/features/history/history-table.tsx`) với cột Thời gian (`dd/mm/yyyy HH:mm`, bấm tiêu đề để đổi chiều, mặc định mới nhất trước) · Thao tác (`actionLabel` của backend, không bao giờ hiện mã tiếng Anh) · Người thực hiện (tên, vai trò mờ bên dưới) · Nội dung thay đổi (`Nhãn: từ → đến`, bản ghi mới tạo hiện `Nhãn: giá trị`, tối đa 3 dòng rồi `+n thay đổi khác`) · Lý do, kèm phân trang như bảng khác. Giá trị rỗng hoặc là mã GUID không hiện.

### 1.7 Phân trang (cuối danh sách)

Thanh thấp, là một khối riêng **nằm ngoài** khung danh sách, cách khung một khoảng nhỏ và luôn ở cuối trang. Không đặt phân trang bên trong vùng cuộn của danh sách.

`Hiển thị [15 dòng]` · đầu · trước · ô số trang · sau · cuối · `1–15 trong N <đối tượng>`.

### 1.8 Thêm mới

Modal, các trường chia nhóm thu gọn được, chân modal có `Bỏ qua` và `Lưu`.

**Nhóm trường (form sections), bắt buộc cho mọi form có quá ~5 trường:**
- Không đổ mọi trường vào một lưới. Mỗi chủ đề là một `CollapsibleSection` (`components/ui/management-screen/management-table.tsx`): thẻ có viền, bo 8px, tiêu đề đậm + một dòng mô tả ngắn (`description`) + chevron để thu gọn/mở; các thẻ cách nhau 12px.
- `columns` = 1 | 2 | 3 tùy độ dài trường (số ngắn dùng 3, bảng như đơn vị quy đổi dùng 1). Nhóm hay dùng mở sẵn; nhóm phụ (xuất hóa đơn, ngân hàng) đóng sẵn, chỉ mở khi đã có dữ liệu hoặc khi thiết lập bắt buộc.
- Phần định danh (mã, tên, loại, nhóm) đứng đầu, không bọc thẻ; ảnh đặt khung riêng bên phải (KiotViet "Tạo hàng hóa").
- Nút "Tạo mới" cạnh một ô chọn là link nhỏ ở bên phải nhãn, không phải nút to cạnh ô (gây lệch hàng).
- Áp dụng: Nhà cung cấp, Khách hàng, Danh mục vật tư; module mới làm theo.

Ngoại lệ: chứng từ có nhiều dòng hàng (phiếu nhập, phiếu trả) mở **trang riêng**: nút quay lại + tiêu đề + ô tìm hàng ở hàng đầu, bảng dòng hàng bên trái, cột thông tin phiếu bên phải với `Lưu tạm` và `Hoàn thành` ở chân cột. Thao tác phá hủy (Xóa phiếu tạm) nằm trong menu `...` ở góc phải.

### 1.9 Lỗi đã gặp, không lặp lại ở module sau

Bố cục:
- Cột lọc và danh sách đều có nền trắng và viền; nền xám nhạt gần như trùng nền trang nên khó nhìn.
- Nội dung mở dòng dùng chiều rộng khung nhìn đo được, không để giãn theo cột. Toàn cục đang ẩn scrollbar nên vùng danh sách phải tự bật lại.

Link sang bản ghi khác:
- Mở danh sách đích bằng `?code=<mã>` (NCC…, KH…, PN…, PT…): màn đích điền mã vào ô tìm kiếm và mở sẵn dòng có mã **khớp chính xác**. Không đưa id (GUID) lên URL: khó đọc, khó chia sẻ. Màn đích đặt `key={code}` cho danh sách để link bấm ngay trong cùng màn (ví dụ từ hộp xem phiếu) cũng nạp lại ô tìm kiếm. Không dùng tên để tìm: tên trùng được và sửa được.
- Dữ liệu tham chiếu đi kèm một chứng từ (nhà cung cấp, khách hàng, phiếu gốc) phải có `code`; thiếu thì bổ sung ở backend, không lấy tên thay.

Ô nhập và hiệu năng form:
- Ô nhập trong form dùng `Field` / `Select` / `Note` (class `omts-control`: cao 34px, chữ 13px, viền bo 6px, vòng focus màu chủ đạo, mũi tên select tự vẽ). Không để `<input>`/`<select>` trần không class.
- Không dùng thẻ `<select>` trực tiếp: dùng `Select` (có nhãn) hoặc `SelectBox` (`src/components/ui/select-box.tsx`, cùng props và `<option>` như `<select>`). Danh sách chọn tự vẽ, mở trên `body`, còn trong `<dialog>` modal thì mở **bên trong chính dialog đó** (dialog nằm ở top layer nên danh sách để trên `body` bị che, trông như danh sách rỗng); mục đang chọn có dấu ✓; select gốc vẫn còn nhưng ẩn để bàn phím, trình đọc màn hình, form và test dùng.
- Danh sách dài (tỉnh/thành, phường/xã) bật `searchable` trên `Select`/`SelectBox`: có ô tìm trên đầu danh sách, không phân biệt hoa thường và dấu. Địa chỉ luôn nhập bằng `AddressFields` (tỉnh/thành → phường/xã → số nhà, đường) và thông tin xuất hóa đơn bằng `InvoiceInfoSection`, cả hai ở `src/features/address-invoice`; không tự dựng ô địa chỉ tự do.
- Bấm chữ trên nhãn (`<label>`) phải vào đúng ô người dùng thấy, không mở bộ chọn của trình duyệt. `SelectBox` tự lo: bấm nhãn (bọc ngoài hay `htmlFor`) mở danh sách tự vẽ, select gốc giữ focus cho bàn phím. Ô ghép nhiều nút (ô số lượng có nút −/+, ô giảm giá) phải để ô nhập đứng **đầu** trong markup, vì nhãn chuyển cú bấm cho control đầu tiên nó chứa. Ô giờ dùng `Field type="time"` (ô giờ chung `TimePickerField`), không dùng `<input type="time">` gốc.
- Ô tích và radio dùng chung cỡ 16px, màu chủ đạo; cột ô tích và cột nút mở dòng trong danh sách căn giữa theo cùng một trục.
- Bật/tắt (thiết lập, lọc tab) dùng `Switch` (`src/components/ui/switch.tsx`, input checkbox `role="switch"` vẽ bằng `.omts-switch`): rộng 40px, cao 22px, theo mẫu KiotViet. Mục khóa luôn bật vẫn hiện đủ đậm, chỉ nhạt màu chủ đạo, **không** làm mờ bằng `opacity`. Ô tích/radio trong hộp thiết lập dùng class `omts-check` (vẽ lại: ô 18px, tick trắng trên nền màu chủ đạo, khi vô hiệu vẫn đủ rõ); không dùng ô tích/radio gốc bị vô hiệu vì trình duyệt tô xám gần như vô hình.
- Màn quản lý không được cuộn trang chính: chỉ cột lọc và danh sách tự cuộn. Phần tử ẩn (`sr-only`, select gốc của `SelectBox`) phải nằm trong một khối `position:relative` có cuộn riêng (`railScroll`, `scroller` đã có sẵn) hoặc `position:fixed`; phần tử `absolute` ẩn nằm thấp trong cột lọc sẽ kéo dài trang và làm trang cuộn.
- Không dùng `backdrop-filter`/blur cho nền dialog hay vùng phủ: trình duyệt vẽ lại cả trang phía sau mỗi lần gõ phím, gây lag.

Lọc khoảng số:
- `Từ`/`Đến` nằm trong ô nền khác với ô nhập.
- Số nhập canh trái, gõ từ trái sang phải.

Lọc thời gian:
- Bảng chọn mở **sang phải**, căn giữa theo mũi tên `>` của ô, có mũi tên kiểu tooltip chỉ về ô; hết chỗ thì mới mở xuống dưới. Mở trên `body` để cột lọc không cắt mất.
- Bảng mốc nhanh đủ lớn để đọc và bấm dễ (pill cao khoảng 34px, chữ 13px).

Lịch chọn khoảng:
- Chữ nhỏ gọn (12px); ngày đang chọn không được to hơn ngày thường.
- Hover một ngày phải cho thấy kết quả nếu bấm: tô trước khoảng và cập nhật dòng `Từ ngày`/`Đến ngày`.
- Chỉnh được riêng từng đầu: bấm `Từ ngày` hoặc `Đến ngày` để chọn đầu đang sửa; mỗi bên lịch có điều hướng tháng riêng.
- Nền hover nằm gọn trong ô ngày.

### 1.10 Thông báo (toast)

Dùng `useToast().notify({ tone, title, description? })` từ `src/components/ui/toast-provider.tsx`, không tự dựng dải thông báo trong trang.

Khi nào dùng:
- **Bắt buộc** sau mỗi thao tác ghi thành công: tạo, lưu, sửa trên dòng, hủy, xóa, ngừng hoạt động / sử dụng lại, nhập file. Tiêu đề nêu việc đã làm kèm mã chứng từ hoặc tên đối tượng: `Đã tạo phiếu chi TT000012.`, `Đã hủy phiếu nhập PN000034.`, `Đã ngừng hoạt động NCC000005.`
- Thao tác chạy nền hoặc hàng loạt không giữ form mở (xóa nhiều phiếu tạm, xuất file thất bại sau khi đã đóng hộp thoại): `danger` cho lỗi.
- **Không** dùng toast cho lỗi nhập liệu hay lỗi máy chủ khi form/hộp thoại còn mở: lỗi hiện ngay trong form (`ErrorNotice`) để người dùng sửa tại chỗ. Không dùng toast thay hộp xác nhận.
- Chuyển trang sau khi lưu (trang soạn phiếu) vẫn gọi toast trước `router.push`; toast nằm ở gốc ứng dụng nên không mất khi đổi trang.

Kiểu dáng (đã cài sẵn, không ghi đè):
- Góc **dưới bên phải**, trượt vào từ phải sang trái (240ms); rộng tối đa 360px; tối đa 3 toast, cái mới ở dưới cùng.
- Chữ 13px, tiêu đề đậm 600; mô tả (nếu có) một dòng ngắn màu xám.
- Mỗi loại một màu riêng, nền nhạt + viền trái 4px + biểu tượng tròn: `success` xanh lá (✓), `danger` đỏ (✕), `warning` cam (!), `info` xanh dương (i). Không dùng màu teal chung của web cho toast vì `success` và `info` trùng màu.
- Tự ẩn: `success` 3,5 giây, `info` 4 giây, `warning` 5 giây, `danger` 6 giây; dừng đếm khi rê chuột hoặc focus; có nút đóng nhỏ.
- `danger` có `role="alert"`, các loại khác `role="status"`.

Kiểm thử: màn hình có gọi toast phải được bọc trong `ToastProvider` khi render trong test.

### 1.11 Màu chủ đạo (Chủ đề)

Người dùng chọn màu chủ đạo trong menu avatar → `Chủ đề` (lưu theo trình duyệt). Màu chọn được đặt vào biến `--omts-brand`, `--omts-brand-hover`, `--omts-brand-soft` và `--omts-color-primary*` trên `<html>`.
- Không viết cứng màu navy `#315a96` / `#294d82` / `#edf3fc` cho thanh menu, nút chính, tab đang chọn, nền hover: dùng `var(--omts-brand, #315a96)` (hoặc `--omts-color-primary` trong `.theme` của màn hình quản lý) để đổi theo chủ đề.
- Màu trạng thái (toast, nhãn Hoàn thành/Đã hủy, số âm) **không** đổi theo chủ đề.

### 1.12 Chỉnh sửa tại chỗ (quyết định 10/11/2026)

- Chỉnh sửa bản ghi hiện có ngay trong dòng đã mở, theo từng subtab; chân subtab có `Bỏ qua` / `Lưu`.
- Pop-up chỉ giữ cho tạo bản ghi, xác nhận đổi trạng thái/thao tác phá hủy và bí mật chỉ hiển thị một lần.

### 1.13 Người lập và thời gian của chứng từ (quyết định 30/11/2026)

- Chỉ **Chủ hợp tác xã** được chọn người lập/người thu/người chi/người nhập và sửa thời gian của chứng từ (phiếu nhập, phiếu trả, phiếu xuất dùng/xuất hủy, phiếu chi, phiếu thu, phiếu lương, phiếu thu chi, đơn đặt hàng...).
- Mọi tài khoản khác (Kế toán, Quản lý vùng, nhân viên có quyền tạo/sửa): người là chính tài khoản đang đăng nhập khi tạo, giữ nguyên người đã lưu khi sửa; thời gian là lúc lưu khi tạo, giữ nguyên thời gian đã lưu khi sửa. Cả hai hiện là chữ thường chỉ đọc (`StampPerson`, `StampTime` trong `src/features/api-workspace/document-stamp.tsx`) và **không gửi** lên API.
- Ô mới có người hoặc thời gian của chứng từ phải dùng hai thành phần này, không tự dựng `PersonPicker`/`DatePickerField withTime` trực tiếp. Backend bỏ qua các trường này từ tài khoản không phải Chủ (`DocumentStampPolicy`), nên giao diện không thể là tuyến bảo vệ duy nhất.

## 2. Nguyên tắc chung

- Không dựng nút, cột, số liệu giả cho chức năng chưa có dữ liệu thật.
- Dữ liệu chỉ hiện theo đúng quyền của tài khoản.
- Có trạng thái đang tải, lỗi kèm cách thử lại, và danh sách trống.
- Vùng nuôi ngừng sử dụng chỉ hiện ở màn Vùng nuôi. Mọi ô chọn vùng khác chỉ liệt kê vùng Đang sử dụng (`loadInUseZones` / `useZoneChoice`), không thêm hậu tố "(ngừng sử dụng)". Ngoại lệ: bản ghi đã gắn với vùng ngừng sử dụng (ví dụ nhân viên đang được phân vào vùng đó) vẫn hiện vùng ấy để người dùng gỡ được.
