-- 006: Offers & promo codes, guest memories, expense ledger, featured video, Cloudinary media,
-- review sources and the logo intro setting.
-- Safe to re-run: CREATE TABLE IF NOT EXISTS, guarded ALTERs and INSERT IGNORE.
-- Import in phpMyAdmin (Import tab) after 001-005.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS offers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  subtitle_bn VARCHAR(500) NULL,
  subtitle_en VARCHAR(500) NULL,
  details_bn TEXT NULL,
  details_en TEXT NULL,
  badge_bn VARCHAR(60) NULL COMMENT 'Short label on the card, e.g. 20% ছাড়',
  badge_en VARCHAR(60) NULL,
  image VARCHAR(500) NULL,
  promo_code VARCHAR(40) NULL COMMENT 'Customers type this on the booking form. Empty = no code needed',
  discount_type ENUM('none','percent','fixed') NOT NULL DEFAULT 'none',
  discount_value DECIMAL(12,2) NOT NULL DEFAULT 0,
  max_discount DECIMAL(12,2) NULL,
  min_amount DECIMAL(12,2) NULL,
  applies_to ENUM('all','tour','event','property','visa') NOT NULL DEFAULT 'all',
  valid_from DATE NULL,
  valid_until DATE NULL,
  usage_limit INT UNSIGNED NULL,
  used_count INT UNSIGNED NOT NULL DEFAULT 0,
  link_url VARCHAR(500) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Big campaign banner on the offers page and homepage',
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_offers_code (promo_code),
  KEY idx_offers_listing (status, valid_until, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS memories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(190) NULL,
  location VARCHAR(120) NULL,
  trip VARCHAR(160) NULL,
  story TEXT NULL,
  media_json TEXT NULL COMMENT 'JSON array of {type:"image"|"video", url}',
  social_url VARCHAR(500) NULL COMMENT 'Facebook / Instagram / TikTok / YouTube post or reel',
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  source ENUM('guest','staff') NOT NULL DEFAULT 'guest',
  reviewed_by INT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_memories_status (status, is_featured, sort_order),
  CONSTRAINT fk_memories_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  spent_on DATE NOT NULL,
  title VARCHAR(255) NOT NULL,
  category ENUM('supplier','hotel','transport','food','guide','visa','marketing','salary','office','refund','other') NOT NULL DEFAULT 'other',
  amount DECIMAL(12,2) NOT NULL,
  paid_to VARCHAR(160) NULL,
  method VARCHAR(40) NULL,
  reference VARCHAR(120) NULL,
  invoice_no VARCHAR(24) NULL COMMENT 'Booking invoice this cost belongs to (optional)',
  notes TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_expenses_date (spent_on),
  KEY idx_expenses_invoice (invoice_no),
  CONSTRAINT fk_expenses_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Featured video (and any section that needs a video or media link).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'home_sections' AND COLUMN_NAME = 'media_url');
SET @s := IF(@c = 0, 'ALTER TABLE home_sections ADD COLUMN media_url VARCHAR(500) NULL AFTER image', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Promo code used on a booking.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'promo_code');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN promo_code VARCHAR(40) NULL AFTER discount', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Where a review came from (Google, Facebook or entered by staff) and a link to it.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'testimonials' AND COLUMN_NAME = 'source');
SET @s := IF(@c = 0, 'ALTER TABLE testimonials ADD COLUMN source ENUM(''manual'',''google'',''facebook'') NOT NULL DEFAULT ''manual'' AFTER tour_label, ADD COLUMN source_url VARCHAR(500) NULL AFTER source', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Media library: files can live on Cloudinary or any https link, not only on this server.
ALTER TABLE media MODIFY size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'media' AND COLUMN_NAME = 'storage');
SET @s := IF(@c = 0, 'ALTER TABLE media ADD COLUMN storage ENUM(''local'',''cloudinary'',''link'') NOT NULL DEFAULT ''local'' AFTER path', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- New homepage sections (shown by default; hide or reorder under Homepage sections).
INSERT IGNORE INTO home_sections (section_key, sort_order, is_visible, heading_bn, heading_en, subheading_bn, subheading_en, max_items) VALUES
('featured_video', 15, 1, 'ভ্রমণচক্রের সাথে এক ঝলক', 'A glimpse of travelling with us', 'আমাদের সাম্প্রতিক ট্যুরের ভিডিও দেখুন আর বন্ধুদের সাথে শেয়ার করুন।', 'Watch a recent trip and share it with your friends.', 1),
('offers', 25, 1, 'চলতি অফার', 'Current offers', 'সীমিত সময়ের ছাড় আর প্রোমো কোড।', 'Limited-time discounts and promo codes.', 3),
('memories', 115, 1, 'অতিথিদের ভ্রমণ স্মৃতি', 'Guest memories', 'আমাদের অতিথিরা যে মুহূর্তগুলো শেয়ার করেছেন।', 'Moments our guests shared with us.', 8);

-- Offers in the header and footer, guest memories in the footer (edit under Menus).
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order)
SELECT 'header', 'অফার', 'Offers', '/offers', 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE location = 'header' AND url = '/offers');
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order)
SELECT 'footer_explore', 'অফার ও প্রোমো কোড', 'Offers & promo codes', '/offers', 7 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE location = 'footer_explore' AND url = '/offers');
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order)
SELECT 'footer_company', 'অতিথিদের স্মৃতি', 'Guest memories', '/memories', 16 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE location = 'footer_company' AND url = '/memories');

INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
('media', '{"cloudinary_cloud_name":"","cloudinary_upload_preset":"","use_cloudinary":false,"video_max_mb":"100","memories_enabled":true,"memories_max_photos":"6","memories_video_mb":"50"}'),
('appearance', '{"intro_mode":"every_load"}');
