# DatSellerShop trên Docker Desktop

Cả bốn dịch vụ dùng chung mã nguồn của dự án. Mọi file cấu hình Docker nằm trong thư mục này. Dockerfile có bốn đích build, Compose chọn đúng đích cho từng dịch vụ.

## Khởi động từ PowerShell

Cần Docker Desktop chạy Linux containers, WSL 2 hoạt động và máy có bật ảo hóa. Mở PowerShell tại thư mục DatSellerShop và chạy

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\docker\start.ps1
```

Lệnh trên chỉ áp dụng chính sách thực thi cho tiến trình PowerShell mới. Script tạo docker/.env nếu chưa có, kiểm tra Compose, build và đợi các dịch vụ sẵn sàng. Sau đó nó gọi check.ps1 để kiểm tra trang /shop, API sản phẩm và dịch vụ thử đồ qua Nginx. Lần đầu cần Internet để tải image và thư viện.

Nếu muốn chạy từng bước, từ thư mục gốc dùng

```powershell
cd docker
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 300
docker compose ps
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\check.ps1
```

| Dịch vụ | Địa chỉ trên máy |
| --- | --- |
| React và Nginx | http://localhost:3000/shop |
| Spring Boot | http://localhost:8081/api/products |
| Node.js | http://localhost:3457/api/health |
| MySQL 8.4 | 127.0.0.1 cổng 3308, tài khoản shop, mật khẩu SHOP_DB_PASSWORD trong .env |

Cổng chỉ lắng nghe trên máy này. Nginx chuyển /api/ đến backend, đổi /ai-api/ thành /api/ của Node và chuyển /address-kit/ đến dịch vụ địa chỉ. Trend Analysis chạy trong backend. Để kiểm tra thử đồ thực tế, mở http://localhost:3000/try-on và thử với ảnh được phép sử dụng. Health chỉ kiểm tra Node. Mô hình bên ngoài vẫn cần mạng và hạn mức.

## Dữ liệu và biến môi trường

MySQL dùng volume datsellershop_mysql-data độc lập. Lần đầu, MySQL tạo smart_fashion_shop và chạy 00 đến 03 từ database, sau đó nạp phần danh mục và voucher của 04 trước mục 11. Không sao chép dữ liệu, tài khoản hoặc mật khẩu từ MySQL trên máy. Phần đơn hàng và đánh giá mẫu cần khách hàng có sẵn nên được bỏ qua. Có thể đăng ký khách hàng mới trên web. Không có tài khoản quản trị mặc định.

Giữ docker/.env riêng trên máy, không commit hoặc gửi cho người khác. Đừng tạo lại mật khẩu khi volume đã tồn tại. Nếu cần, điền HF_TOKEN, Cloudinary, VNPay hoặc SMTP trong file này rồi chạy lại docker compose up -d. Không đưa application-local.properties hoặc .env của các dịch vụ vào image. Dùng config --quiet để tránh in giá trị nhạy cảm.

## Vận hành trong thư mục docker

- Xem log bằng `docker compose logs --tail 80 db backend ai frontend`.
- Dừng và giữ dữ liệu bằng `docker compose down`. Tránh tùy chọn -v vì nó xóa volume.
- Sau khi sửa code, chạy `docker compose up -d --build --wait`. Khi đổi schema cần sao lưu và cập nhật database đã tồn tại. Build lại không tự chạy lại SQL trên volume cũ. Hibernate chỉ kiểm tra schema.
- Nếu WSL báo thiếu ảo hóa, kiểm tra Virtualization trong Task Manager và Virtual Machine Platform trong Windows Features. Sau khi bật và khởi động lại, kiểm tra `wsl --status`, `docker version` và `docker compose version` trước khi chạy.
