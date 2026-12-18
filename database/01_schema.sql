-- DatSellerShop official schema for the 33 active application tables.
-- Tables 1-20: core shop. Tables 21-33 and the users columns credentials_changed_at / must_change_password:
-- account support (admin password reset, audit), support chat, fashion trends and the homepage showcase.
-- Derived from current JPA entities.
-- Apply to an empty database (after 00_create_database.sql, or a temporary clone database).
-- Does not DROP objects. Does not create legacy tables: user, customer, category.

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------
-- 1. roles
-- ---------------------------------------------------------------------------
CREATE TABLE roles (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name ENUM('CUSTOMER', 'STAFF', 'ADMIN') NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2. users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    username VARCHAR(50) NOT NULL,
    email VARCHAR(100) NOT NULL,
    password_hash VARCHAR(150) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(20) NULL,
    status ENUM('ACTIVE', 'INACTIVE', 'BLOCKED') NOT NULL,
    credentials_changed_at DATETIME(6) NULL,
    must_change_password BIT(1) NOT NULL DEFAULT b'0',
    PRIMARY KEY (id),
    UNIQUE KEY uk_users_username (username),
    UNIQUE KEY uk_users_email (email),
    KEY idx_users_email (email),
    KEY idx_users_phone_number (phone_number),
    KEY idx_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 3. user_roles
-- ---------------------------------------------------------------------------
CREATE TABLE user_roles (
    user_id BIGINT NOT NULL,
    role_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user_id FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_user_roles_role_id FOREIGN KEY (role_id) REFERENCES roles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 4. addresses
-- ---------------------------------------------------------------------------
CREATE TABLE addresses (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    user_id BIGINT NOT NULL,
    recipient_name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(20) NOT NULL,
    province VARCHAR(100) NOT NULL,
    district VARCHAR(100) NOT NULL,
    ward VARCHAR(100) NOT NULL,
    address_line VARCHAR(255) NOT NULL,
    is_default BIT(1) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_addresses_user_id (user_id),
    CONSTRAINT fk_addresses_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 5. categories
-- ---------------------------------------------------------------------------
CREATE TABLE categories (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL,
    description VARCHAR(500) NULL,
    status ENUM('ACTIVE', 'INACTIVE') NOT NULL,
    parent_id BIGINT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_categories_slug (slug),
    KEY idx_categories_parent_id (parent_id),
    CONSTRAINT fk_categories_parent_id FOREIGN KEY (parent_id) REFERENCES categories (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 6. brands
-- ---------------------------------------------------------------------------
CREATE TABLE brands (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL,
    description VARCHAR(500) NULL,
    logo_url VARCHAR(500) NULL,
    status ENUM('ACTIVE', 'INACTIVE') NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_brands_name (name),
    UNIQUE KEY uk_brands_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 7. sizes
-- ---------------------------------------------------------------------------
CREATE TABLE sizes (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(30) NOT NULL,
    display_order INT NOT NULL,
    active BIT(1) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_sizes_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 8. colors
-- ---------------------------------------------------------------------------
CREATE TABLE colors (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(50) NOT NULL,
    hex_code VARCHAR(7) NULL,
    active BIT(1) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_colors_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 9. products
-- ---------------------------------------------------------------------------
CREATE TABLE products (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(220) NOT NULL,
    description VARCHAR(5000) NULL,
    price DECIMAL(15,2) NOT NULL,
    sale_price DECIMAL(15,2) NULL,
    category_id BIGINT NOT NULL,
    brand_id BIGINT NOT NULL,
    status ENUM('ACTIVE', 'INACTIVE', 'DRAFT') NOT NULL,
    featured BIT(1) NOT NULL,
    gender VARCHAR(20) NOT NULL DEFAULT 'UNISEX',
    try_on_keywords VARCHAR(255) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_products_slug (slug),
    KEY idx_products_category_id (category_id),
    KEY idx_products_brand_id (brand_id),
    CONSTRAINT fk_products_category_id FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT fk_products_brand_id FOREIGN KEY (brand_id) REFERENCES brands (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 10. product_images
-- ---------------------------------------------------------------------------
CREATE TABLE product_images (
    id BIGINT NOT NULL AUTO_INCREMENT,
    product_id BIGINT NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    alt_text VARCHAR(200) NULL,
    is_primary BIT(1) NOT NULL,
    sort_order INT NOT NULL,
    PRIMARY KEY (id),
    KEY idx_product_images_product_id (product_id),
    CONSTRAINT fk_product_images_product_id FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 11. product_variants
-- ---------------------------------------------------------------------------
CREATE TABLE product_variants (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    product_id BIGINT NOT NULL,
    size_id BIGINT NULL,
    color_id BIGINT NULL,
    sku VARCHAR(64) NOT NULL,
    stock_quantity INT NOT NULL,
    active BIT(1) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_product_variants_sku (sku),
    KEY idx_product_variants_product_id (product_id),
    KEY idx_product_variants_size_id (size_id),
    KEY idx_product_variants_color_id (color_id),
    CONSTRAINT fk_product_variants_product_id FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT fk_product_variants_size_id FOREIGN KEY (size_id) REFERENCES sizes (id),
    CONSTRAINT fk_product_variants_color_id FOREIGN KEY (color_id) REFERENCES colors (id),
    CONSTRAINT chk_product_variants_stock_quantity CHECK (stock_quantity >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 12. carts
-- ---------------------------------------------------------------------------
CREATE TABLE carts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_carts_user_id (user_id),
    CONSTRAINT fk_carts_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 13. cart_items
-- ---------------------------------------------------------------------------
CREATE TABLE cart_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    cart_id BIGINT NOT NULL,
    product_variant_id BIGINT NOT NULL,
    quantity INT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_cart_items_cart_id_product_variant_id (cart_id, product_variant_id),
    KEY idx_cart_items_cart_id (cart_id),
    KEY idx_cart_items_product_variant_id (product_variant_id),
    CONSTRAINT fk_cart_items_cart_id FOREIGN KEY (cart_id) REFERENCES carts (id),
    CONSTRAINT fk_cart_items_product_variant_id FOREIGN KEY (product_variant_id) REFERENCES product_variants (id),
    CONSTRAINT chk_cart_items_quantity CHECK (quantity >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 14. wishlists
-- ---------------------------------------------------------------------------
CREATE TABLE wishlists (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_wishlists_user_id (user_id),
    CONSTRAINT fk_wishlists_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 15. wishlist_items
-- ---------------------------------------------------------------------------
CREATE TABLE wishlist_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    wishlist_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_wishlist_items_wishlist_id_product_id (wishlist_id, product_id),
    KEY idx_wishlist_items_wishlist_id (wishlist_id),
    KEY idx_wishlist_items_product_id (product_id),
    CONSTRAINT fk_wishlist_items_wishlist_id FOREIGN KEY (wishlist_id) REFERENCES wishlists (id),
    CONSTRAINT fk_wishlist_items_product_id FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 16. vouchers
-- ---------------------------------------------------------------------------
CREATE TABLE vouchers (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    code VARCHAR(40) NOT NULL,
    type ENUM('PERCENT', 'FIXED') NOT NULL,
    discount_value DECIMAL(15,2) NOT NULL,
    min_order_amount DECIMAL(15,2) NULL,
    max_discount_amount DECIMAL(15,2) NULL,
    usage_limit INT NULL,
    used_count INT NOT NULL,
    start_at DATETIME(6) NOT NULL,
    end_at DATETIME(6) NOT NULL,
    active BIT(1) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_vouchers_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 17. orders
-- Historical document. Shipping fields are snapshots, not an Address FK.
-- ---------------------------------------------------------------------------
CREATE TABLE orders (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    order_number VARCHAR(40) NOT NULL,
    user_id BIGINT NOT NULL,
    status ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPING', 'DELIVERED', 'CANCELLED', 'RETURNED') NOT NULL,
    subtotal DECIMAL(15,2) NOT NULL,
    discount_amount DECIMAL(15,2) NOT NULL,
    shipping_fee DECIMAL(15,2) NOT NULL,
    total_amount DECIMAL(15,2) NOT NULL,
    voucher_id BIGINT NULL,
    voucher_code VARCHAR(40) NULL,
    voucher_type ENUM('PERCENT', 'FIXED') NULL,
    voucher_discount_value DECIMAL(15,2) NULL,
    recipient_name VARCHAR(100) NOT NULL,
    recipient_phone VARCHAR(20) NOT NULL,
    shipping_province VARCHAR(100) NOT NULL,
    shipping_district VARCHAR(100) NOT NULL,
    shipping_ward VARCHAR(100) NOT NULL,
    shipping_address_line VARCHAR(255) NOT NULL,
    customer_note VARCHAR(500) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_orders_order_number (order_number),
    KEY idx_orders_user_id (user_id),
    KEY idx_orders_created_at (created_at),
    KEY idx_orders_voucher_id (voucher_id),
    CONSTRAINT fk_orders_user_id FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_orders_voucher_id FOREIGN KEY (voucher_id) REFERENCES vouchers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 18. order_items
-- Historical line snapshots. product_id / variant_id are scalars, not catalog FKs.
-- ---------------------------------------------------------------------------
CREATE TABLE order_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    product_slug VARCHAR(220) NOT NULL,
    sku VARCHAR(64) NOT NULL,
    size_name VARCHAR(30) NULL,
    color_name VARCHAR(50) NULL,
    product_image_url VARCHAR(500) NULL,
    unit_price DECIMAL(15,2) NOT NULL,
    quantity INT NOT NULL,
    line_total DECIMAL(15,2) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_order_items_order_id (order_id),
    CONSTRAINT fk_order_items_order_id FOREIGN KEY (order_id) REFERENCES orders (id),
    CONSTRAINT chk_order_items_quantity CHECK (quantity >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 19. payments
-- One payment row per order.
-- ---------------------------------------------------------------------------
CREATE TABLE payments (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    payment_reference VARCHAR(40) NOT NULL,
    order_id BIGINT NOT NULL,
    method ENUM('COD', 'BANK_QR', 'VNPAY') NOT NULL,
    status ENUM('PENDING', 'PAID', 'FAILED', 'CANCELLED') NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    qr_content VARCHAR(2000) NULL,
    provider_reference VARCHAR(100) NULL,
    paid_at DATETIME(6) NULL,
    failure_reason VARCHAR(255) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_payments_payment_reference (payment_reference),
    UNIQUE KEY uk_payments_order_id (order_id),
    CONSTRAINT fk_payments_order_id FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 20. product_reviews
-- ---------------------------------------------------------------------------
CREATE TABLE product_reviews (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    user_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    rating INT NOT NULL,
    comment VARCHAR(2000) NULL,
    admin_reply VARCHAR(2000) NULL,
    replied_at DATETIME(6) NULL,
    status ENUM('PUBLISHED', 'HIDDEN') NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_product_reviews_user_id_product_id (user_id, product_id),
    KEY idx_product_reviews_product_id_status (product_id, status),
    CONSTRAINT fk_product_reviews_user_id FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_product_reviews_product_id FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT chk_product_reviews_rating CHECK (rating >= 1 AND rating <= 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 21. password_reset_tokens (one-time, SHA-256 hashed, expiring; ADMIN-sent reset links)
-- ---------------------------------------------------------------------------
CREATE TABLE password_reset_tokens (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    user_id BIGINT NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    used_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_password_reset_tokens_hash (token_hash),
    KEY idx_password_reset_tokens_user (user_id),
    CONSTRAINT fk_password_reset_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 22-24. trend_topics, trend_import_batches, trend_hashtag_metrics
-- ---------------------------------------------------------------------------
-- Fashion trend definitions curated by the shop: which hashtags form a trend and which keywords match products.
CREATE TABLE trend_topics (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    slug VARCHAR(80) NOT NULL,
    name VARCHAR(120) NOT NULL,
    garment_type ENUM('TOPS', 'BOTTOMS', 'ONE_PIECES', 'OUTERWEAR', 'FOOTWEAR', 'ACCESSORIES', 'STYLE') NOT NULL,
    description VARCHAR(500) NULL,
    hashtags VARCHAR(1000) NOT NULL,
    keywords VARCHAR(1000) NOT NULL,
    active BIT(1) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_topics_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One imported snapshot of hashtag metrics (Creative Center export, Business API pull, manual or DEMO fixture).
CREATE TABLE trend_import_batches (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    source ENUM('TIKTOK_CREATIVE_CENTER', 'TIKTOK_BUSINESS_API', 'MANUAL', 'DEMO') NOT NULL,
    source_url VARCHAR(500) NULL,
    region VARCHAR(10) NOT NULL,
    collected_at DATETIME(6) NOT NULL,
    period_days INT NULL,
    demo BIT(1) NOT NULL,
    record_count INT NOT NULL,
    note VARCHAR(500) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_batches_source_region_collected (source, region, collected_at),
    KEY idx_trend_batches_region_collected (region, collected_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Metrics exactly as provided by the source; NULL when the source did not supply that metric.
CREATE TABLE trend_hashtag_metrics (
    id BIGINT NOT NULL AUTO_INCREMENT,
    batch_id BIGINT NOT NULL,
    hashtag VARCHAR(100) NOT NULL,
    rank_position INT NULL,
    views BIGINT NULL,
    posts BIGINT NULL,
    popularity INT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_metrics_batch_hashtag (batch_id, hashtag),
    KEY idx_trend_metrics_hashtag (hashtag),
    CONSTRAINT fk_trend_metrics_batch FOREIGN KEY (batch_id) REFERENCES trend_import_batches (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 25-27. account_audit_logs, support_conversations, support_messages
-- ---------------------------------------------------------------------------
CREATE TABLE account_audit_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    actor_user_id BIGINT NOT NULL,
    actor_username VARCHAR(50) NOT NULL,
    target_user_id BIGINT NOT NULL,
    target_username VARCHAR(50) NOT NULL,
    action VARCHAR(40) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_account_audit_logs_target (target_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE support_conversations (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    customer_id BIGINT NOT NULL,
    assigned_staff_id BIGINT NULL,
    status VARCHAR(20) NOT NULL,
    last_message_at DATETIME(6) NOT NULL,
    customer_last_read_at DATETIME(6) NULL,
    staff_last_read_at DATETIME(6) NULL,
    closed_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    KEY idx_support_conversations_status (status, last_message_at),
    KEY idx_support_conversations_customer (customer_id),
    KEY idx_support_conversations_staff (assigned_staff_id, status),
    CONSTRAINT fk_support_conversations_customer FOREIGN KEY (customer_id) REFERENCES users (id),
    CONSTRAINT fk_support_conversations_staff FOREIGN KEY (assigned_staff_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE support_messages (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    conversation_id BIGINT NOT NULL,
    sender_id BIGINT NOT NULL,
    sender_role VARCHAR(20) NOT NULL,
    content VARCHAR(2000) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_support_messages_conversation (conversation_id, id),
    CONSTRAINT fk_support_messages_conversation FOREIGN KEY (conversation_id) REFERENCES support_conversations (id) ON DELETE CASCADE,
    CONSTRAINT fk_support_messages_sender FOREIGN KEY (sender_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 28-33. trend_sync_runs, trend_notifications, trend_notification_reads, trend_product_mappings,
--        homepage_showcase_items, trend_weekly_reports
-- ---------------------------------------------------------------------------
-- One row per sync attempt (scheduled slot or manual). run_key is unique, so a scheduled slot runs
-- once even after a restart or with several backend instances.
CREATE TABLE trend_sync_runs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    run_key VARCHAR(80) NOT NULL,
    trigger_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    started_at DATETIME(6) NOT NULL,
    finished_at DATETIME(6) NULL,
    batch_id BIGINT NULL,
    hashtags_updated INT NOT NULL,
    fast_declines INT NOT NULL,
    message VARCHAR(1000) NULL,
    triggered_by BIGINT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_sync_runs_key (run_key),
    KEY idx_trend_sync_runs_started (started_at),
    CONSTRAINT fk_trend_sync_runs_batch FOREIGN KEY (batch_id) REFERENCES trend_import_batches (id) ON DELETE SET NULL,
    CONSTRAINT fk_trend_sync_runs_user FOREIGN KEY (triggered_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ADMIN-only notifications (sync result, missing data, fast declines, weekly report). dedup_key is unique so the
-- same event never produces two notifications.
CREATE TABLE trend_notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    type VARCHAR(30) NOT NULL,
    severity VARCHAR(10) NOT NULL,
    title VARCHAR(200) NOT NULL,
    body VARCHAR(2000) NULL,
    link VARCHAR(255) NULL,
    dedup_key VARCHAR(190) NOT NULL,
    demo BIT(1) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_notifications_dedup (dedup_key),
    KEY idx_trend_notifications_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which ADMIN has read which notification.
CREATE TABLE trend_notification_reads (
    id BIGINT NOT NULL AUTO_INCREMENT,
    notification_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    read_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_notification_reads (notification_id, user_id),
    CONSTRAINT fk_trend_reads_notification FOREIGN KEY (notification_id) REFERENCES trend_notifications (id) ON DELETE CASCADE,
    CONSTRAINT fk_trend_reads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ADMIN decisions on hashtag <-> product matches: CONFIRMED (always related) or REJECTED (never suggest/warn).
CREATE TABLE trend_product_mappings (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    hashtag VARCHAR(100) NOT NULL,
    product_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL,
    note VARCHAR(300) NULL,
    updated_by BIGINT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_mappings_hashtag_product (hashtag, product_id),
    KEY idx_trend_mappings_product (product_id),
    CONSTRAINT fk_trend_mappings_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_trend_mappings_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Homepage Gallery / New Arrivals picked by ADMIN (max 8 per area, enforced in backend).
CREATE TABLE homepage_showcase_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    section_type VARCHAR(20) NOT NULL,
    product_id BIGINT NOT NULL,
    display_order INT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_showcase_section_product (section_type, product_id),
    UNIQUE KEY uk_showcase_section_order (section_type, display_order),
    KEY idx_showcase_product (product_id),
    CONSTRAINT fk_showcase_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT chk_showcase_section CHECK (section_type IN ('GALLERY', 'NEW_ARRIVALS')),
    CONSTRAINT chk_showcase_order CHECK (display_order BETWEEN 1 AND 8)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Weekly trend report, stored even when the email fails so it can be retried.
CREATE TABLE trend_weekly_reports (
    id BIGINT NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    report_key VARCHAR(80) NOT NULL,
    week_start DATE NOT NULL,
    demo BIT(1) NOT NULL,
    data_status VARCHAR(20) NOT NULL,
    content_json LONGTEXT NOT NULL,
    email_status VARCHAR(20) NOT NULL,
    email_attempts INT NOT NULL,
    email_recipients INT NOT NULL,
    email_error VARCHAR(500) NULL,
    emailed_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_trend_weekly_reports_key (report_key),
    KEY idx_trend_weekly_reports_week (week_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
