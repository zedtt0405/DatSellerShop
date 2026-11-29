-- DatSellerShop full seed data for demo & production testing
-- Safe to run after 01_schema.sql and 02_seed_roles.sql

SET NAMES utf8mb4;

-- 1. Grant ADMIN and STAFF roles to 'admin' account if present
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name IN ('ADMIN', 'STAFF')
WHERE u.username = 'admin';

-- 2. Default shipping addresses for demo customers
INSERT INTO addresses (created_at, updated_at, user_id, recipient_name, phone_number, province, district, ward, address_line, is_default)
SELECT NOW(6), NOW(6), id, 'Nguyễn Minh Anh', '0902000002', 'TP. Hồ Chí Minh', 'Quận 1', 'Phường Bến Nghé', '123 Lê Lợi', b'1'
FROM users WHERE username = 'khachhang1'
AND NOT EXISTS (SELECT 1 FROM addresses a WHERE a.user_id = users.id);

INSERT INTO addresses (created_at, updated_at, user_id, recipient_name, phone_number, province, district, ward, address_line, is_default)
SELECT NOW(6), NOW(6), id, 'Trần Hoàng Nam', '0903000003', 'Hà Nội', 'Quận Cầu Giấy', 'Phường Dịch Vọng', '45 Trần Thái Tông', b'1'
FROM users WHERE username = 'khachhang2'
AND NOT EXISTS (SELECT 1 FROM addresses a WHERE a.user_id = users.id);

-- 3. Categories (6)
INSERT INTO categories (created_at, updated_at, name, slug, description, status, parent_id) VALUES
(NOW(6), NOW(6), 'Áo thun & Polo', 'ao-thun-polo', 'Áo thun cotton, áo polo basic và form rộng năng động.', 'ACTIVE', NULL),
(NOW(6), NOW(6), 'Áo sơ mi & Áo kiểu', 'ao-so-mi-kieu', 'Áo sơ mi linen, poplin công sở và áo kiểu thanh lịch.', 'ACTIVE', NULL),
(NOW(6), NOW(6), 'Áo khoác & Blazer', 'ao-khoac-blazer', 'Blazer dáng suông, trench coat và áo khoác ngoài cao cấp.', 'ACTIVE', NULL),
(NOW(6), NOW(6), 'Quần jeans & Quần tây', 'quan-jeans-quan-tay', 'Quần âu ống đứng, quần jeans selvedge và quần culottes.', 'ACTIVE', NULL),
(NOW(6), NOW(6), 'Chân váy', 'chan-vay', 'Chân váy midi xếp ly, chân váy chữ A thanh lịch.', 'ACTIVE', NULL),
(NOW(6), NOW(6), 'Váy & Đầm liền', 'vay-dam-lien', 'Đầm sơ mi, đầm suông dự tiệc và dạo phố.', 'ACTIVE', NULL)
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), status = 'ACTIVE';

-- 4. Brands (5)
INSERT INTO brands (created_at, updated_at, name, slug, description, logo_url, status) VALUES
(NOW(6), NOW(6), 'DatStudio', 'datstudio', 'Thương hiệu thời trang tối giản hiện đại.', NULL, 'ACTIVE'),
(NOW(6), NOW(6), 'UrbanMinimal', 'urban-minimal', 'Phong cách đường phố tinh giản, chất liệu thoáng mát.', NULL, 'ACTIVE'),
(NOW(6), NOW(6), 'SaigonAtelier', 'saigon-atelier', 'Thiết kế công sở và dự tiệc tinh tế.', NULL, 'ACTIVE'),
(NOW(6), NOW(6), 'NordicWear', 'nordic-wear', 'Cảm hứng Bắc Âu với form dáng chuẩn mực.', NULL, 'ACTIVE'),
(NOW(6), NOW(6), 'LinenHouse', 'linen-house', 'Chuyên các dòng sản phẩm sợi lanh tự nhiên.', NULL, 'ACTIVE')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), status = 'ACTIVE';

-- 5. Sizes (5)
INSERT INTO sizes (name, display_order, active) VALUES
('S', 1, b'1'),
('M', 2, b'1'),
('L', 3, b'1'),
('XL', 4, b'1'),
('Free Size', 5, b'1')
ON DUPLICATE KEY UPDATE display_order = VALUES(display_order), active = b'1';

-- 6. Colors (8)
INSERT INTO colors (name, hex_code, active) VALUES
('Đen', '#111111', b'1'),
('Trắng', '#FFFFFF', b'1'),
('Be', '#E8DFCA', b'1'),
('Xanh Navy', '#1E3A5F', b'1'),
('Xanh Olive', '#556B2F', b'1'),
('Nâu Đất', '#6F4E37', b'1'),
('Xám Tro', '#808080', b'1'),
('Đỏ Đô', '#800020', b'1')
ON DUPLICATE KEY UPDATE hex_code = VALUES(hex_code), active = b'1';

-- 7. Products (16)
INSERT INTO products (created_at, updated_at, name, slug, description, price, sale_price, category_id, brand_id, status, featured) VALUES
(NOW(6), NOW(6), 'Áo Thun Cotton Oversize Minimal', 'ao-thun-cotton-oversize-minimal',
 'Chất liệu 100% Cotton Compact 250gsm dày dặn, đứng form, thấm hút mồ hôi tốt. Phù hợp mặc hàng ngày hoặc phối layer.',
 350000.00, 279000.00,
 (SELECT id FROM categories WHERE slug = 'ao-thun-polo'),
 (SELECT id FROM brands WHERE slug = 'urban-minimal'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Áo Polo Pique Cổ Dệt Cao Cấp', 'ao-polo-pique-co-det',
 'Vải cá sấu Pique thoáng khí, cổ dệt bo chuẩn form không bai dão sau nhiều lần giặt.',
 490000.00, 420000.00,
 (SELECT id FROM categories WHERE slug = 'ao-thun-polo'),
 (SELECT id FROM brands WHERE slug = 'datstudio'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Áo Thun Basic Slim Fit Cổ Tròn', 'ao-thun-basic-slim-fit',
 'Áo thun trơn dáng ôm vừa vặn, dễ phối cùng quần jeans hoặc quần tây công sở.',
 290000.00, NULL,
 (SELECT id FROM categories WHERE slug = 'ao-thun-polo'),
 (SELECT id FROM brands WHERE slug = 'datstudio'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Áo Sơ Mi Linen Tự Nhiên Dáng Suông', 'ao-so-mi-linen-tu-nhien',
 'Sợi lanh tự nhiên thoáng mát, đường may tỉ mỉ, mang lại vẻ ngoài phóng khoáng và thanh lịch.',
 620000.00, 520000.00,
 (SELECT id FROM categories WHERE slug = 'ao-so-mi-kieu'),
 (SELECT id FROM brands WHERE slug = 'linen-house'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Áo Sơ Mi Poplin Công Sở Classic', 'ao-so-mi-poplin-cong-so',
 'Vải Poplin ít nhăn, bề mặt mịn mượt, cổ áo cứng cáp phù hợp môi trường làm việc chuyên nghiệp.',
 580000.00, NULL,
 (SELECT id FROM categories WHERE slug = 'ao-so-mi-kieu'),
 (SELECT id FROM brands WHERE slug = 'saigon-atelier'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Áo Kiểu Tay Phồng Cổ Vuông Satin', 'ao-kieu-tay-phong-satin',
 'Chất liệu lụa satin mềm rủ, tôn dáng vai thanh thoát, dễ phối cùng chân váy midi hoặc quần âu.',
 540000.00, 460000.00,
 (SELECT id FROM categories WHERE slug = 'ao-so-mi-kieu'),
 (SELECT id FROM brands WHERE slug = 'saigon-atelier'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Áo Khoác Blazer Hai Hàng Khuy Nordic', 'ao-khoac-blazer-hai-hang-khuy',
 'Thiết kế vai vuông nhẹ, lót lụa bên trong thoáng nhẹ, tôn phong thái hiện đại.',
 1350000.00, 1150000.00,
 (SELECT id FROM categories WHERE slug = 'ao-khoac-blazer'),
 (SELECT id FROM brands WHERE slug = 'nordic-wear'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Áo Khoác Trench Coat Dáng Dài', 'ao-khoac-trench-coat-dang-dai',
 'Vải kaki trượt nước nhẹ, kèm đai thắt eo tạo điểm nhấn thanh lịch cho những ngày se lạnh.',
 1690000.00, 1450000.00,
 (SELECT id FROM categories WHERE slug = 'ao-khoac-blazer'),
 (SELECT id FROM brands WHERE slug = 'nordic-wear'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Áo Khoác Denim Jacket Streetwear', 'ao-khoac-denim-jacket-streetwear',
 'Denim 13oz wash mềm tự nhiên, đường chỉ nổi chắc chắn, phong cách trẻ trung.',
 980000.00, 840000.00,
 (SELECT id FROM categories WHERE slug = 'ao-khoac-blazer'),
 (SELECT id FROM brands WHERE slug = 'urban-minimal'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Quần Tây Ống Đứng Xếp Ly Trước', 'quan-tay-ong-dung-xep-ly',
 'Chất liệu tuyết mưa cao cấp đứng dáng, cạp cao tôn chân, phù hợp cả đi làm và dạo phố.',
 650000.00, 560000.00,
 (SELECT id FROM categories WHERE slug = 'quan-jeans-quan-tay'),
 (SELECT id FROM brands WHERE slug = 'saigon-atelier'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Quần Jeans Ống Suông Straight Selvedge', 'quan-jeans-ong-suong-straight',
 'Vải denim cotton 100% bền màu, form straight cổ điển dễ phối cùng áo thun và sneaker.',
 790000.00, 690000.00,
 (SELECT id FROM categories WHERE slug = 'quan-jeans-quan-tay'),
 (SELECT id FROM brands WHERE slug = 'urban-minimal'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Quần Culottes Linen Ống Rộng', 'quan-culottes-linen-ong-rong',
 'Thiết kế ống rộng thoáng nhẹ, lưng thun sau co giãn thoải mái cả ngày dài.',
 590000.00, NULL,
 (SELECT id FROM categories WHERE slug = 'quan-jeans-quan-tay'),
 (SELECT id FROM brands WHERE slug = 'linen-house'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Chân Váy Midi Xếp Ly Thanh Lịch', 'chan-vay-midi-xep-ly',
 'Nếp ly sắc nét giữ form lâu, độ dài qua gối che khuyết điểm tốt.',
 620000.00, 530000.00,
 (SELECT id FROM categories WHERE slug = 'chan-vay'),
 (SELECT id FROM brands WHERE slug = 'saigon-atelier'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Chân Váy Chữ A Kaki Cạp Cao', 'chan-vay-chu-a-kaki',
 'Form chữ A trẻ trung, chất kaki cotton mềm mịn không nhăn nhàu.',
 480000.00, NULL,
 (SELECT id FROM categories WHERE slug = 'chan-vay'),
 (SELECT id FROM brands WHERE slug = 'datstudio'),
 'ACTIVE', b'0'),

(NOW(6), NOW(6), 'Đầm Sơ Mi Linen Thắt Eo', 'dam-so-mi-linen-that-eo',
 'Thiết kế đầm sơ mi thanh lịch kèm dây thắt eo tùy chỉnh dáng, phù hợp đi làm và du lịch.',
 890000.00, 750000.00,
 (SELECT id FROM categories WHERE slug = 'vay-dam-lien'),
 (SELECT id FROM brands WHERE slug = 'linen-house'),
 'ACTIVE', b'1'),

(NOW(6), NOW(6), 'Đầm Suông Dự Tiệc Lụa Satin', 'dam-suong-du-tiec-satin',
 'Chất lụa satin ánh mờ sang trọng, đường cắt tối giản tôn nét nữ tính hiện đại.',
 1180000.00, 990000.00,
 (SELECT id FROM categories WHERE slug = 'vay-dam-lien'),
 (SELECT id FROM brands WHERE slug = 'saigon-atelier'),
 'ACTIVE', b'0')
ON DUPLICATE KEY UPDATE name = VALUES(name), price = VALUES(price), sale_price = VALUES(sale_price), status = 'ACTIVE';

-- 8. Product Images (2 images per product using verified local storefront assets)
INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order)
SELECT p.id, v.url, p.name, v.is_primary, v.sort_order
FROM products p
JOIN (
  SELECT 'ao-thun-cotton-oversize-minimal' AS slug, '/images/home/arrival-1.jpg' AS url, b'1' AS is_primary, 1 AS sort_order
  UNION ALL SELECT 'ao-thun-cotton-oversize-minimal', '/images/home/minimal.jpg', b'0', 2
  UNION ALL SELECT 'ao-polo-pique-co-det', '/images/home/arrival-2.jpg', b'1', 1
  UNION ALL SELECT 'ao-polo-pique-co-det', '/images/home/gallery-1.jpg', b'0', 2
  UNION ALL SELECT 'ao-thun-basic-slim-fit', '/images/home/minimal.jpg', b'1', 1
  UNION ALL SELECT 'ao-thun-basic-slim-fit', '/images/home/arrival-1.jpg', b'0', 2
  UNION ALL SELECT 'ao-so-mi-linen-tu-nhien', '/images/home/office.jpg', b'1', 1
  UNION ALL SELECT 'ao-so-mi-linen-tu-nhien', '/images/home/arrival-3.jpg', b'0', 2
  UNION ALL SELECT 'ao-so-mi-poplin-cong-so', '/images/home/arrival-3.jpg', b'1', 1
  UNION ALL SELECT 'ao-so-mi-poplin-cong-so', '/images/home/office.jpg', b'0', 2
  UNION ALL SELECT 'ao-kieu-tay-phong-satin', '/images/home/gallery-2.jpg', b'1', 1
  UNION ALL SELECT 'ao-kieu-tay-phong-satin', '/images/home/featured.jpg', b'0', 2
  UNION ALL SELECT 'ao-khoac-blazer-hai-hang-khuy', '/images/home/featured.jpg', b'1', 1
  UNION ALL SELECT 'ao-khoac-blazer-hai-hang-khuy', '/images/home/office.jpg', b'0', 2
  UNION ALL SELECT 'ao-khoac-trench-coat-dang-dai', '/images/home/season.jpg', b'1', 1
  UNION ALL SELECT 'ao-khoac-trench-coat-dang-dai', '/images/home/gallery-3.jpg', b'0', 2
  UNION ALL SELECT 'ao-khoac-denim-jacket-streetwear', '/images/home/street.jpg', b'1', 1
  UNION ALL SELECT 'ao-khoac-denim-jacket-streetwear', '/images/home/arrival-4.jpg', b'0', 2
  UNION ALL SELECT 'quan-tay-ong-dung-xep-ly', '/images/home/gallery-1.jpg', b'1', 1
  UNION ALL SELECT 'quan-tay-ong-dung-xep-ly', '/images/home/office.jpg', b'0', 2
  UNION ALL SELECT 'quan-jeans-ong-suong-straight', '/images/home/street.jpg', b'1', 1
  UNION ALL SELECT 'quan-jeans-ong-suong-straight', '/images/home/gallery-4.jpg', b'0', 2
  UNION ALL SELECT 'quan-culottes-linen-ong-rong', '/images/home/minimal.jpg', b'1', 1
  UNION ALL SELECT 'quan-culottes-linen-ong-rong', '/images/home/season.jpg', b'0', 2
  UNION ALL SELECT 'chan-vay-midi-xep-ly', '/images/home/gallery-3.jpg', b'1', 1
  UNION ALL SELECT 'chan-vay-midi-xep-ly', '/images/home/arrival-2.jpg', b'0', 2
  UNION ALL SELECT 'chan-vay-chu-a-kaki', '/images/home/arrival-4.jpg', b'1', 1
  UNION ALL SELECT 'chan-vay-chu-a-kaki', '/images/home/gallery-2.jpg', b'0', 2
  UNION ALL SELECT 'dam-so-mi-linen-that-eo', '/images/home/gallery-4.jpg', b'1', 1
  UNION ALL SELECT 'dam-so-mi-linen-that-eo', '/images/home/hero.jpg', b'0', 2
  UNION ALL SELECT 'dam-suong-du-tiec-satin', '/images/home/hero.jpg', b'1', 1
  UNION ALL SELECT 'dam-suong-du-tiec-satin', '/images/home/featured.jpg', b'0', 2
) v ON v.slug = p.slug
WHERE NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id = p.id);

-- 9. Product Variants (4-6 variants per product)
INSERT INTO product_variants (created_at, updated_at, product_id, size_id, color_id, sku, stock_quantity, active)
SELECT NOW(6), NOW(6), p.id, s.id, c.id,
       CONCAT('DSS-', LPAD(p.id, 3, '0'), '-', s.name, '-', c.id),
       25, b'1'
FROM products p
JOIN sizes s ON s.name IN ('S', 'M', 'L')
JOIN colors c ON c.name IN ('Đen', 'Trắng')
ON DUPLICATE KEY UPDATE stock_quantity = VALUES(stock_quantity), active = b'1';

-- 10. Vouchers (4)
INSERT INTO vouchers (created_at, updated_at, code, type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, start_at, end_at, active) VALUES
(NOW(6), NOW(6), 'WELCOME10', 'PERCENT', 10.00, 300000.00, 100000.00, 500, 12, DATE_SUB(NOW(6), INTERVAL 7 DAY), DATE_ADD(NOW(6), INTERVAL 180 DAY), b'1'),
(NOW(6), NOW(6), 'FREESHIP30', 'FIXED', 30000.00, 250000.00, 30000.00, 1000, 45, DATE_SUB(NOW(6), INTERVAL 7 DAY), DATE_ADD(NOW(6), INTERVAL 180 DAY), b'1'),
(NOW(6), NOW(6), 'DATSHOP50', 'FIXED', 50000.00, 500000.00, 50000.00, 300, 8, DATE_SUB(NOW(6), INTERVAL 7 DAY), DATE_ADD(NOW(6), INTERVAL 180 DAY), b'1'),
(NOW(6), NOW(6), 'VIP20', 'PERCENT', 20.00, 1000000.00, 200000.00, 100, 3, DATE_SUB(NOW(6), INTERVAL 7 DAY), DATE_ADD(NOW(6), INTERVAL 180 DAY), b'1')
ON DUPLICATE KEY UPDATE active = b'1', end_at = VALUES(end_at);

-- 11. Sample Completed Orders & Reviews for Analytics + Product Detail Reviews
INSERT INTO orders (created_at, updated_at, order_number, user_id, status, subtotal, discount_amount, shipping_fee, total_amount, voucher_id, voucher_code, voucher_type, voucher_discount_value, recipient_name, recipient_phone, shipping_province, shipping_district, shipping_ward, shipping_address_line, customer_note)
SELECT DATE_SUB(NOW(6), INTERVAL 3 DAY), NOW(6), 'ORD-20261126-0001', u.id, 'DELIVERED', 799000.00, 50000.00, 30000.00, 779000.00, NULL, 'DATSHOP50', 'FIXED', 50000.00, 'Nguyễn Minh Anh', '0902000002', 'TP. Hồ Chí Minh', 'Quận 1', 'Phường Bến Nghé', '123 Lê Lợi', 'Giao giờ hành chính'
FROM users u WHERE u.username = 'khachhang1'
AND NOT EXISTS (SELECT 1 FROM orders WHERE order_number = 'ORD-20261126-0001');

INSERT INTO orders (created_at, updated_at, order_number, user_id, status, subtotal, discount_amount, shipping_fee, total_amount, voucher_id, voucher_code, voucher_type, voucher_discount_value, recipient_name, recipient_phone, shipping_province, shipping_district, shipping_ward, shipping_address_line, customer_note)
SELECT DATE_SUB(NOW(6), INTERVAL 1 DAY), NOW(6), 'ORD-20261128-0002', u.id, 'SHIPPING', 1150000.00, 0.00, 0.00, 1150000.00, NULL, NULL, NULL, NULL, 'Trần Hoàng Nam', '0903000003', 'Hà Nội', 'Quận Cầu Giấy', 'Phường Dịch Vọng', '45 Trần Thái Tông', NULL
FROM users u WHERE u.username = 'khachhang2'
AND NOT EXISTS (SELECT 1 FROM orders WHERE order_number = 'ORD-20261128-0002');

INSERT INTO payments (created_at, updated_at, payment_reference, order_id, method, status, amount, qr_content, provider_reference, paid_at, failure_reason)
SELECT NOW(6), NOW(6), 'PAY-20261126-0001', o.id, 'BANK_QR', 'PAID', o.total_amount, NULL, 'VCB-DEMO-0001', DATE_SUB(NOW(6), INTERVAL 3 DAY), NULL
FROM orders o WHERE o.order_number = 'ORD-20261126-0001'
AND NOT EXISTS (SELECT 1 FROM payments WHERE order_id = o.id);

INSERT INTO payments (created_at, updated_at, payment_reference, order_id, method, status, amount, qr_content, provider_reference, paid_at, failure_reason)
SELECT NOW(6), NOW(6), 'PAY-20261128-0002', o.id, 'COD', 'PENDING', o.total_amount, NULL, NULL, NULL, NULL
FROM orders o WHERE o.order_number = 'ORD-20261128-0002'
AND NOT EXISTS (SELECT 1 FROM payments WHERE order_id = o.id);

-- 12. Product Reviews (PUBLISHED)
INSERT IGNORE INTO product_reviews (created_at, updated_at, user_id, product_id, rating, comment, status)
SELECT NOW(6), NOW(6),
       (SELECT id FROM users WHERE username = 'khachhang1'),
       p.id, 5, 'Chất vải rất dày dặn, form chuẩn đẹp và tính năng thử đồ AI giúp mình chọn đúng kiểu cực kỳ tiện!', 'PUBLISHED'
FROM products p
WHERE p.slug IN ('ao-thun-cotton-oversize-minimal', 'ao-so-mi-linen-tu-nhien', 'ao-khoac-blazer-hai-hang-khuy', 'dam-so-mi-linen-that-eo');

INSERT IGNORE INTO product_reviews (created_at, updated_at, user_id, product_id, rating, comment, status)
SELECT NOW(6), NOW(6),
       (SELECT id FROM users WHERE username = 'khachhang2'),
       p.id, 5, 'Giao hàng nhanh, đóng gói cẩn thận, lên dáng rất ưng ý.', 'PUBLISHED'
FROM products p
WHERE p.slug IN ('ao-thun-cotton-oversize-minimal', 'quan-jeans-ong-suong-straight', 'ao-khoac-denim-jacket-streetwear');
