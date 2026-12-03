# Danh sách API Backend — DatSellerShop

- **Base URL (Spring Boot):** `http://localhost:8080`
- **Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **Xác thực:** JWT Bearer Token (`Authorization: Bearer <token>`)
- **Tổng hợp từ mã nguồn:** 27 Controllers (16 Public/Customer Controllers + 11 Admin Controllers)

---

## I. Nhóm Public & Khách hàng (Customer)

### 1. Xác thực (`AuthController`) — `/api/auth`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Đăng ký tài khoản khách hàng mới |
| `POST` | `/api/auth/login` | Public | Đăng nhập, trả về JWT access token & thông tin user |
| `GET` | `/api/auth/me` | Authenticated | Lấy thông tin người dùng hiện tại từ token |

### 2. Hồ sơ cá nhân (`ProfileController`) — `/api/profile`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/profile` | Authenticated | Xem thông tin tài khoản cá nhân |
| `PUT` | `/api/profile` | Authenticated | Cập nhật họ tên, số điện thoại |
| `PUT` | `/api/profile/password` | Authenticated | Đổi mật khẩu tài khoản |

### 3. Sổ địa chỉ (`AddressController`) — `/api/addresses`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/addresses` | Authenticated | Lấy danh sách địa chỉ giao hàng của người dùng |
| `POST` | `/api/addresses` | Authenticated | Thêm địa chỉ giao hàng mới |
| `PUT` | `/api/addresses/{addressId}` | Authenticated | Cập nhật thông tin địa chỉ giao hàng |
| `DELETE` | `/api/addresses/{addressId}` | Authenticated | Xóa địa chỉ giao hàng |
| `PATCH` | `/api/addresses/{addressId}/default` | Authenticated | Đặt làm địa chỉ giao hàng mặc định |

### 4. Sản phẩm & Thuộc tính (Public Catalog)
| Module | Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| **Product** | `GET` | `/api/products` | Public | Tìm kiếm, lọc (`q`, `category`, `brand`), sắp xếp & phân trang sản phẩm |
| **Product** | `GET` | `/api/products/{slug}` | Public | Lấy chi tiết sản phẩm theo `slug` (kèm ảnh & biến thể) |
| **Category** | `GET` | `/api/categories` | Public | Lấy danh sách danh mục đang hoạt động |
| **Brand** | `GET` | `/api/brands` | Public | Lấy danh sách thương hiệu đang hoạt động |
| **Color** | `GET` | `/api/colors` | Public | Lấy danh sách màu sắc đang hoạt động |
| **Size** | `GET` | `/api/sizes` | Public | Lấy danh sách kích thước đang hoạt động |
| **Public Review** | `GET` | `/api/products/{slug}/reviews` | Public | Lấy danh sách đánh giá công khai của sản phẩm |

### 5. Giỏ hàng (`CartController`) — `/api/cart`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/cart` | `CUSTOMER` | Xem giỏ hàng hiện tại của khách hàng |
| `POST` | `/api/cart/items` | `CUSTOMER` | Thêm biến thể sản phẩm vào giỏ hàng |
| `PUT` | `/api/cart/items/{itemId}` | `CUSTOMER` | Cập nhật số lượng sản phẩm trong giỏ |
| `DELETE` | `/api/cart/items/{itemId}` | `CUSTOMER` | Xóa 1 sản phẩm khỏi giỏ hàng |
| `DELETE` | `/api/cart/items` | `CUSTOMER` | Xóa toàn bộ sản phẩm trong giỏ hàng |

### 6. Danh sách yêu thích (`WishlistController`) — `/api/wishlist`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/wishlist` | `CUSTOMER` | Xem danh sách sản phẩm yêu thích |
| `POST` | `/api/wishlist/items` | `CUSTOMER` | Thêm sản phẩm vào danh sách yêu thích |
| `GET` | `/api/wishlist/items/{productId}/status` | `CUSTOMER` | Kiểm tra sản phẩm đã có trong yêu thích chưa |
| `DELETE` | `/api/wishlist/items/{productId}` | `CUSTOMER` | Bỏ 1 sản phẩm khỏi danh sách yêu thích |
| `DELETE` | `/api/wishlist/items` | `CUSTOMER` | Xóa toàn bộ danh sách yêu thích |

### 7. Mã giảm giá (`VoucherController`) — `/api/vouchers`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/vouchers/validate` | `CUSTOMER` | Kiểm tra tính hợp lệ & tính số tiền giảm của mã voucher |

### 8. Thanh toán & Đơn hàng (`CheckoutController`, `OrderController`, `PaymentController`)
| Module | Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| **Checkout** | `POST` | `/api/checkout` | `CUSTOMER` | Đặt hàng từ giỏ hàng hiện tại (trừ tồn kho, áp voucher) |
| **Order** | `GET` | `/api/orders` | `CUSTOMER` | Lấy danh sách đơn hàng của tôi (phân trang) |
| **Order** | `GET` | `/api/orders/{orderNumber}` | `CUSTOMER` | Xem chi tiết đơn hàng theo mã đơn |
| **Order** | `PATCH` | `/api/orders/{orderNumber}/cancel` | `CUSTOMER` | Hủy đơn hàng của tôi (khi ở trạng thái cho phép) |
| **Payment** | `GET` | `/api/orders/{orderNumber}/payment` | `CUSTOMER` | Xem thông tin thanh toán của đơn hàng |
| **Payment** | `POST` | `/api/orders/{orderNumber}/payment` | `CUSTOMER` | Tạo yêu cầu thanh toán (`COD` / `BANK_QR`) cho đơn hàng |

### 9. Đánh giá của khách hàng (`ReviewController`) — `/api/reviews`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/reviews/me` | `CUSTOMER` | Lấy danh sách đánh giá do tôi đã viết |
| `POST` | `/api/reviews` | `CUSTOMER` | Tạo đánh giá mới cho sản phẩm đã mua |
| `PUT` | `/api/reviews/{reviewId}` | `CUSTOMER` | Chỉnh sửa đánh giá của tôi |
| `DELETE` | `/api/reviews/{reviewId}` | `CUSTOMER` | Xóa đánh giá của tôi |

---

## II. Nhóm Quản trị (Admin & Staff)

### 10. Thống kê Dashboard (`AdminDashboardController`) — `/api/admin/dashboard`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard/summary` | `ADMIN`, `STAFF` | Tổng quan doanh thu, số đơn, khách hàng, sản phẩm |
| `GET` | `/api/admin/dashboard/revenue-chart` | `ADMIN`, `STAFF` | Dữ liệu biểu đồ doanh thu theo ngày |
| `GET` | `/api/admin/dashboard/best-selling-products` | `ADMIN`, `STAFF` | Top sản phẩm bán chạy |

### 11. Quản lý Sản phẩm, Ảnh & Biến thể (`AdminProductController`) — `/api/admin/products`
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/products` | `ADMIN`, `STAFF` | Danh sách toàn bộ sản phẩm (kèm tìm kiếm, lọc, phân trang) |
| `GET` | `/api/admin/products/{id}` | `ADMIN`, `STAFF` | Xem chi tiết sản phẩm theo ID |
| `POST` | `/api/admin/products` | `ADMIN`, `STAFF` | Tạo sản phẩm mới |
| `PUT` | `/api/admin/products/{id}` | `ADMIN`, `STAFF` | Cập nhật thông tin sản phẩm |
| `GET` | `/api/admin/products/{productId}/images` | `ADMIN`, `STAFF` | Lấy danh sách ảnh của sản phẩm |
| `POST` | `/api/admin/products/{productId}/images` | `ADMIN`, `STAFF` | Thêm ảnh mới cho sản phẩm |
| `PUT` | `/api/admin/products/{productId}/images/{imageId}` | `ADMIN`, `STAFF` | Cập nhật ảnh sản phẩm (URL, alt, primary, thứ tự) |
| `DELETE` | `/api/admin/products/{productId}/images/{imageId}` | `ADMIN`, `STAFF` | Xóa ảnh khỏi sản phẩm |
| `GET` | `/api/admin/products/{productId}/variants` | `ADMIN`, `STAFF` | Lấy danh sách biến thể (Size/Màu/SKU/Tồn kho) |
| `POST` | `/api/admin/products/{productId}/variants` | `ADMIN`, `STAFF` | Tạo biến thể mới cho sản phẩm |
| `PUT` | `/api/admin/products/{productId}/variants/{variantId}` | `ADMIN`, `STAFF` | Cập nhật thông tin biến thể |
| `PATCH` | `/api/admin/products/{productId}/variants/{variantId}/stock` | `ADMIN`, `STAFF` | Cập nhật nhanh số lượng tồn kho biến thể |

### 12. Quản lý Danh mục, Thương hiệu, Màu sắc, Kích thước
| Module | Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| **Category** | `GET` | `/api/admin/categories` | `ADMIN`, `STAFF` | Lấy tất cả danh mục |
| **Category** | `POST` | `/api/admin/categories` | `ADMIN` | Tạo danh mục mới |
| **Category** | `PUT` | `/api/admin/categories/{id}` | `ADMIN` | Cập nhật danh mục |
| **Brand** | `GET` | `/api/admin/brands` | `ADMIN`, `STAFF` | Lấy tất cả thương hiệu |
| **Brand** | `POST` | `/api/admin/brands` | `ADMIN` | Tạo thương hiệu mới |
| **Brand** | `PUT` | `/api/admin/brands/{id}` | `ADMIN` | Cập nhật thương hiệu |
| **Color** | `GET` | `/api/admin/colors` | `ADMIN`, `STAFF` | Lấy tất cả màu sắc |
| **Color** | `POST` | `/api/admin/colors` | `ADMIN` | Tạo màu sắc mới |
| **Color** | `PUT` | `/api/admin/colors/{id}` | `ADMIN` | Cập nhật màu sắc |
| **Size** | `GET` | `/api/admin/sizes` | `ADMIN`, `STAFF` | Lấy tất cả kích thước |
| **Size** | `POST` | `/api/admin/sizes` | `ADMIN` | Tạo kích thước mới |
| **Size** | `PUT` | `/api/admin/sizes/{id}` | `ADMIN` | Cập nhật kích thước |

### 13. Quản lý Đơn hàng & Thanh toán (`AdminOrderController`, `AdminPaymentController`)
| Module | Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| **Order** | `GET` | `/api/admin/orders` | `ADMIN`, `STAFF` | Danh sách đơn hàng (lọc, tìm kiếm, phân trang) |
| **Order** | `GET` | `/api/admin/orders/{orderNumber}` | `ADMIN`, `STAFF` | Chi tiết đơn hàng theo mã đơn |
| **Order** | `PATCH` | `/api/admin/orders/{orderNumber}/status` | `ADMIN`, `STAFF` | Cập nhật trạng thái đơn hàng (`CONFIRMED`, `SHIPPING`, `DELIVERED`,...) |
| **Payment** | `GET` | `/api/admin/payments` | `ADMIN`, `STAFF` | Danh sách giao dịch thanh toán |
| **Payment** | `GET` | `/api/admin/payments/{paymentReference}` | `ADMIN`, `STAFF` | Chi tiết giao dịch theo mã thanh toán |
| **Payment** | `PATCH` | `/api/admin/payments/{paymentReference}/status` | `ADMIN`, `STAFF` | Cập nhật trạng thái thanh toán (`PAID`, `FAILED`, `CANCELLED`) |

### 14. Quản lý Khách hàng, Đánh giá & Voucher
| Module | Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| **Customer** | `GET` | `/api/admin/customers` | `ADMIN`, `STAFF` | Danh sách khách hàng |
| **Customer** | `GET` | `/api/admin/customers/{customerId}` | `ADMIN`, `STAFF` | Chi tiết khách hàng theo ID |
| **Customer** | `GET` | `/api/admin/customers/{customerId}/orders` | `ADMIN`, `STAFF` | Lịch sử đơn hàng của khách hàng |
| **Customer** | `PATCH` | `/api/admin/customers/{customerId}/status` | `ADMIN` | Khóa / mở khóa tài khoản khách hàng |
| **Review** | `GET` | `/api/admin/reviews` | `ADMIN`, `STAFF` | Danh sách toàn bộ đánh giá |
| **Review** | `GET` | `/api/admin/reviews/{reviewId}` | `ADMIN`, `STAFF` | Chi tiết đánh giá theo ID |
| **Review** | `PATCH` | `/api/admin/reviews/{reviewId}/status` | `ADMIN`, `STAFF` | Ẩn / hiện đánh giá (`PUBLISHED` / `HIDDEN`) |
| **Voucher** | `GET` | `/api/admin/vouchers` | `ADMIN` | Danh sách mã giảm giá |
| **Voucher** | `GET` | `/api/admin/vouchers/{id}` | `ADMIN` | Chi tiết mã giảm giá theo ID |
| **Voucher** | `POST` | `/api/admin/vouchers` | `ADMIN` | Tạo mã giảm giá mới |
| **Voucher** | `PUT` | `/api/admin/vouchers/{id}` | `ADMIN` | Cập nhật mã giảm giá |

---

## III. Dịch vụ AI Virtual Try-On (`ai-service`) — Cổng `3456`

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Kiểm tra trạng thái AI Service & cấu hình `HF_TOKEN` |
| `POST` | `/api/tryon` | Public | Nhận `personImage`, `garmentImage` (hoặc `garmentImageUrl`), `category`, `quality`, trả về ảnh thử đồ AI (`data:image/...;base64,...`) |
