# OMTS: tình trạng sửa lỗi Round 1

- Nguồn: `OMTS_Danh_sach_loi_Round1_25-11-2026.xlsx` (20 lỗi, BUG-70 đến BUG-89, theo SRS v6.2)
- Cập nhật: 28/11/2026
- Cách đối chiếu: lịch sử commit, ghi chép lúc sửa và soát code một số điểm trên `develop`. **Chưa test lại trên trình duyệt.**
- Phần đã sửa nằm ở web PR #31 và backend PR #142 (đã merge).

## Tổng kết

| Tình trạng | Số lỗi | Mã lỗi |
|---|---|---|
| Đã sửa | 16 | 70, 72, 74, 75, 76, 77, 78, 79, 80, 82, 83, 84, 85, 86, 88, 89 |
| Sửa một phần | 3 | 73, 81, 87 |
| Chưa sửa | 1 | 71 |

## Chi tiết

| Mã lỗi | Mức độ | Nội dung | Tình trạng | Ghi chú |
|---|---|---|---|---|
| BUG-70 | Trung bình | Chọn nhiều vùng chỉ tải vùng đầu tiên | Đã sửa | Bè nuôi và Chất lượng nước |
| BUG-71 | Thấp | Tổng quan, khối "Chờ chủ hoàn tất" báo lỗi | **Chưa sửa** | Chưa tái hiện được trên máy. Cần test lại trên bản mới; còn lỗi thì gửi tên request bị 400 |
| BUG-72 | Thấp | Ghi "chỉ có 1 Kế toán" dù đang có 2 | Đã sửa | Đã bỏ câu này |
| BUG-73 | Cao | Quản lý vùng có quyền mua hàng, bán hàng | **Một phần** | Đã bỏ hóa đơn bán, khách hàng. Quản lý vùng **vẫn** tạo phiếu nhập trực tiếp, xuất dùng vật tư, công bố truy xuất. Chưa có bước Chủ HTX duyệt mua hàng |
| BUG-74 | Cao | Kế toán thiếu quyền xem hồ sơ nuôi, không làm được mua hàng | Đã sửa | Xem hồ sơ nuôi; làm nhà cung cấp, phiếu nhập, xuất dùng |
| BUG-75 | Thấp | Tên quyền hiện tiếng Anh | Đã sửa | Sửa ở backend |
| BUG-76 | Thấp | Đọc ảnh máy đo lỗi, báo tiếng Anh | Đã sửa | |
| BUG-77 | Trung bình | pH quá 3 số thập phân không báo | Đã sửa (khác đề xuất) | **Cảnh báo, xác nhận rồi cho lưu**, không chặn |
| BUG-78 | Thấp | Chưa chọn bè, nút Lưu không phản hồi | Đã sửa | Báo ô còn thiếu |
| BUG-79 | Thấp | Chưa cài ngưỡng vẫn hiện "Trong ngưỡng" | Đã sửa | Hiện "Chưa đặt ngưỡng" |
| BUG-80 | Trung bình | Thời điểm đo quá 15 ngày vẫn lưu | Đã sửa (khác đề xuất) | **Cảnh báo, xác nhận rồi cho lưu**, không chặn |
| BUG-81 | Thấp | Nhật ký chăm sóc sai chỉ báo lỗi chung | **Một phần** | Web báo rõ ngày trước khi mở chu kỳ, bỏ thông báo tiếng Anh. Backend vẫn trả lỗi chung nếu lỗi lọt qua web. Giới hạn ảnh giữ 10 (tester ghi 3) |
| BUG-82 | Trung bình | Kế toán thấy doanh thu ở Tổng quan | Đã sửa | Chỉ ẩn trên web |
| BUG-83 | Thấp | Menu Kế toán có mục không mở được | Đã sửa | |
| BUG-84 | Trung bình | Kế toán có nút Gộp hồ sơ khách | Đã sửa | Chỉ ẩn nút trên web |
| BUG-85 | Cao | Kế toán không mở được Bảng lương | Đã sửa | Lập, sửa, trả lương; chốt và hủy vẫn của Chủ HTX |
| BUG-86 | Trung bình | Nhật ký cấp quyền thiếu vùng, vai trò | Đã sửa | |
| BUG-87 | Trung bình | Thêm bè không cần vị trí bản đồ | **Một phần** | Mới bắt nhập ô "Vị trí" bằng chữ. Vĩ độ, kinh độ để trống vẫn lưu được |
| BUG-88 | Trung bình | Quản lý vùng kiêm Kế toán bị báo không có quyền ở Bè nuôi | Đã sửa | |
| BUG-89 | Thấp | Bỏ vùng cuối không cảnh báo | Đã sửa | |

## Lưu ý khi test lại

- Backend phải là bản mới nhất (mới thấy đúng quyền Kế toán ở BUG-74, 85, 88).
- Test tích hợp backend chưa chạy trọn bộ lúc sửa; CI đang tạm tắt phần này (PR #144).
- File Excel chưa được cập nhật cột "Trạng thái" (cả 20 lỗi còn ghi "Mới").

## Việc còn lại

1. BUG-87: bắt buộc ghim vị trí trên bản đồ khi thêm bè.
2. BUG-71: tái hiện lại trên backend mới.
3. BUG-73: chốt quy tắc rồi làm tiếp.
4. BUG-81: backend trả lỗi có tên ô.

## Câu hỏi cần chốt

1. BUG-73: còn cần bước Chủ HTX duyệt mua hàng của Quản lý vùng không, hay giữ mua trực tiếp? Quản lý vùng có được xuất dùng vật tư và công bố truy xuất không?
2. BUG-87: chỉ bắt buộc tọa độ với bè mới, bè cũ chưa có tọa độ vẫn sửa được?
3. BUG-77, 80: tester có chấp nhận "cảnh báo rồi cho lưu" thay cho chặn không?
