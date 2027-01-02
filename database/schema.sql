-- VromonChokro CMS: initial schema
-- MySQL 8.0+ / MariaDB 10.6+ (Hostinger). utf8mb4 throughout for Bengali text.
-- Non-destructive: every statement uses IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(30) NULL,
  job_title VARCHAR(80) NULL,
  avatar VARCHAR(500) NULL,
  password_hash VARCHAR(255) NOT NULL,
  pin_hash VARCHAR(255) NULL COMMENT 'bcrypt hash of the optional ERP sign-in PIN',
  role ENUM('super_admin','admin','editor','support','reservations','accounts') NOT NULL DEFAULT 'editor',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  failed_logins INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) NOT NULL COMMENT 'sha256 of the session token; the raw token only lives in the cookie',
  user_id INT UNSIGNED NOT NULL,
  csrf_token CHAR(64) NOT NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  expires_at DATETIME NOT NULL,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ip VARCHAR(45) NOT NULL,
  email VARCHAR(190) NULL,
  success TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_login_attempts_ip (ip, created_at),
  KEY idx_login_attempts_email (email, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  action VARCHAR(50) NOT NULL,
  entity VARCHAR(50) NULL,
  entity_id VARCHAR(64) NULL,
  details TEXT NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_activity_created (created_at),
  KEY idx_activity_entity (entity, entity_id),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(100) NOT NULL,
  setting_value LONGTEXT NOT NULL COMMENT 'JSON',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  file_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NULL,
  path VARCHAR(500) NOT NULL COMMENT 'public URL path, e.g. /uploads/2026/12/x.webp',
  storage ENUM('local','cloudinary','link') NOT NULL DEFAULT 'local',
  mime VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  width INT UNSIGNED NULL,
  height INT UNSIGNED NULL,
  alt_bn VARCHAR(255) NULL,
  alt_en VARCHAR(255) NULL,
  folder VARCHAR(100) NOT NULL DEFAULT 'general',
  uploaded_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_media_folder (folder, created_at),
  CONSTRAINT fk_media_user FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS destinations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  region ENUM('domestic','international') NOT NULL DEFAULT 'domestic',
  name_bn VARCHAR(160) NOT NULL,
  name_en VARCHAR(160) NULL,
  country_bn VARCHAR(100) NULL,
  country_en VARCHAR(100) NULL,
  summary_bn TEXT NULL,
  summary_en TEXT NULL,
  description_bn LONGTEXT NULL,
  description_en LONGTEXT NULL,
  cover_image VARCHAR(500) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_destinations_slug (slug),
  KEY idx_destinations_status (status, region, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tours (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  category ENUM('domestic','international','offbeat') NOT NULL DEFAULT 'domestic',
  destination_id INT UNSIGNED NULL,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  summary_bn TEXT NULL,
  summary_en TEXT NULL,
  content_bn LONGTEXT NULL,
  content_en LONGTEXT NULL,
  duration_bn VARCHAR(100) NULL,
  duration_en VARCHAR(100) NULL,
  location_bn VARCHAR(160) NULL,
  location_en VARCHAR(160) NULL,
  price_from DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'BDT',
  price_note_bn VARCHAR(255) NULL,
  price_note_en VARCHAR(255) NULL,
  highlights_bn TEXT NULL COMMENT 'one item per line',
  highlights_en TEXT NULL,
  inclusions_bn TEXT NULL,
  inclusions_en TEXT NULL,
  exclusions_bn TEXT NULL,
  exclusions_en TEXT NULL,
  itinerary LONGTEXT NULL COMMENT 'JSON array of {title_bn,title_en,body_bn,body_en}',
  cover_image VARCHAR(500) NULL,
  gallery LONGTEXT NULL COMMENT 'JSON array of image paths',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tours_slug (slug),
  KEY idx_tours_listing (status, category, sort_order),
  KEY idx_tours_featured (is_featured, status),
  KEY idx_tours_destination (destination_id),
  CONSTRAINT fk_tours_destination FOREIGN KEY (destination_id) REFERENCES destinations (id) ON DELETE SET NULL,
  CONSTRAINT fk_tours_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_tours_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  category ENUM('domestic','international') NOT NULL DEFAULT 'domestic',
  destination_id INT UNSIGNED NULL,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  summary_bn TEXT NULL,
  summary_en TEXT NULL,
  content_bn LONGTEXT NULL,
  content_en LONGTEXT NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NULL,
  duration_bn VARCHAR(100) NULL,
  duration_en VARCHAR(100) NULL,
  location_bn VARCHAR(160) NULL,
  location_en VARCHAR(160) NULL,
  price_from DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'BDT',
  price_note_bn VARCHAR(255) NULL,
  price_note_en VARCHAR(255) NULL,
  booking_open TINYINT(1) NOT NULL DEFAULT 1,
  cover_image VARCHAR(500) NULL,
  gallery LONGTEXT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_events_slug (slug),
  KEY idx_events_dates (status, start_at, end_at),
  KEY idx_events_destination (destination_id),
  CONSTRAINT fk_events_destination FOREIGN KEY (destination_id) REFERENCES destinations (id) ON DELETE SET NULL,
  CONSTRAINT fk_events_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_events_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS visas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  country_bn VARCHAR(100) NOT NULL,
  country_en VARCHAR(100) NULL,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  summary_bn TEXT NULL,
  summary_en TEXT NULL,
  processing_time_bn VARCHAR(120) NULL,
  processing_time_en VARCHAR(120) NULL,
  fee DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'BDT',
  fee_note_bn VARCHAR(255) NULL,
  fee_note_en VARCHAR(255) NULL,
  requirements_bn LONGTEXT NULL,
  requirements_en LONGTEXT NULL,
  content_bn LONGTEXT NULL,
  content_en LONGTEXT NULL,
  cover_image VARCHAR(500) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_visas_slug (slug),
  KEY idx_visas_status (status, sort_order),
  CONSTRAINT fk_visas_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_visas_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS properties (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  type ENUM('resort','houseboat') NOT NULL,
  destination_id INT UNSIGNED NULL,
  name_bn VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NULL,
  summary_bn TEXT NULL,
  summary_en TEXT NULL,
  content_bn LONGTEXT NULL,
  content_en LONGTEXT NULL,
  location_bn VARCHAR(160) NULL,
  location_en VARCHAR(160) NULL,
  price_from DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'BDT',
  price_note_bn VARCHAR(255) NULL,
  price_note_en VARCHAR(255) NULL,
  check_in VARCHAR(30) NULL,
  check_out VARCHAR(30) NULL,
  rooms SMALLINT UNSIGNED NULL,
  max_guests SMALLINT UNSIGNED NULL,
  amenities_bn TEXT NULL COMMENT 'one item per line',
  amenities_en TEXT NULL,
  facts LONGTEXT NULL COMMENT 'JSON array of {label_bn,label_en,value}',
  cover_image VARCHAR(500) NULL,
  gallery LONGTEXT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_properties_slug (slug),
  KEY idx_properties_listing (status, type, sort_order),
  CONSTRAINT fk_properties_destination FOREIGN KEY (destination_id) REFERENCES destinations (id) ON DELETE SET NULL,
  CONSTRAINT fk_properties_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_properties_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blog_categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  name_bn VARCHAR(160) NOT NULL,
  name_en VARCHAR(160) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_blog_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blog_posts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  category_id INT UNSIGNED NULL,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  excerpt_bn TEXT NULL,
  excerpt_en TEXT NULL,
  content_bn LONGTEXT NULL,
  content_en LONGTEXT NULL,
  cover_image VARCHAR(500) NULL,
  author_name VARCHAR(120) NULL,
  tags VARCHAR(500) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'draft',
  publish_at DATETIME NULL,
  published_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_blog_posts_slug (slug),
  KEY idx_blog_posts_listing (status, published_at),
  KEY idx_blog_posts_category (category_id),
  CONSTRAINT fk_blog_posts_category FOREIGN KEY (category_id) REFERENCES blog_categories (id) ON DELETE SET NULL,
  CONSTRAINT fk_blog_posts_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_blog_posts_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS testimonials (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NULL,
  location VARCHAR(120) NULL,
  quote_bn TEXT NOT NULL,
  quote_en TEXT NULL,
  rating TINYINT UNSIGNED NULL,
  photo VARCHAR(500) NULL,
  tour_label VARCHAR(160) NULL,
  source ENUM('manual','google','facebook') NOT NULL DEFAULT 'manual',
  source_url VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'published',
  publish_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_testimonials_status (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category VARCHAR(50) NOT NULL DEFAULT 'general',
  question_bn VARCHAR(500) NOT NULL,
  question_en VARCHAR(500) NULL,
  answer_bn TEXT NOT NULL,
  answer_en TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'published',
  publish_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_faqs_status (status, category, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gallery_items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind ENUM('photo','reel') NOT NULL DEFAULT 'photo',
  title_bn VARCHAR(255) NULL,
  title_en VARCHAR(255) NULL,
  image VARCHAR(500) NOT NULL,
  video_url VARCHAR(500) NULL,
  album VARCHAR(100) NOT NULL DEFAULT 'general',
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'published',
  publish_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_gallery_listing (status, kind, album, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hero_slides (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  subtitle_bn VARCHAR(500) NULL,
  subtitle_en VARCHAR(500) NULL,
  image VARCHAR(500) NOT NULL,
  link_url VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'published',
  publish_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_hero_status (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS home_sections (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  section_key VARCHAR(60) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  heading_bn VARCHAR(255) NULL,
  heading_en VARCHAR(255) NULL,
  subheading_bn TEXT NULL,
  subheading_en TEXT NULL,
  image VARCHAR(500) NULL,
  media_url VARCHAR(500) NULL,
  button_label_bn VARCHAR(100) NULL,
  button_label_en VARCHAR(100) NULL,
  button_url VARCHAR(500) NULL,
  max_items TINYINT UNSIGNED NOT NULL DEFAULT 6,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_home_sections_key (section_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  location ENUM('header','footer_explore','footer_company','footer_legal') NOT NULL DEFAULT 'header',
  parent_id INT UNSIGNED NULL,
  label_bn VARCHAR(120) NOT NULL,
  label_en VARCHAR(120) NULL,
  badge_bn VARCHAR(20) NULL,
  badge_en VARCHAR(20) NULL,
  url VARCHAR(500) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  open_new_tab TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_menu_location (location, parent_id, sort_order),
  CONSTRAINT fk_menu_parent FOREIGN KEY (parent_id) REFERENCES menu_items (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enquiries (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  reference VARCHAR(20) NOT NULL,
  kind ENUM('booking','custom','visa','property','general') NOT NULL DEFAULT 'booking',
  item_type VARCHAR(30) NULL,
  item_id INT UNSIGNED NULL,
  item_title VARCHAR(255) NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(190) NULL,
  destination VARCHAR(160) NULL,
  travel_date DATE NULL,
  adults SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  children SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  message TEXT NULL,
  status ENUM('new','contacted','follow_up','confirmed','cancelled') NOT NULL DEFAULT 'new',
  source VARCHAR(30) NOT NULL DEFAULT 'website',
  locale CHAR(2) NOT NULL DEFAULT 'bn',
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  assigned_to INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_enquiries_reference (reference),
  KEY idx_enquiries_status (status, created_at),
  KEY idx_enquiries_phone (phone),
  CONSTRAINT fk_enquiries_assigned FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enquiry_notes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  enquiry_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  note TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_enquiry_notes_enquiry (enquiry_id, created_at),
  CONSTRAINT fk_enquiry_notes_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries (id) ON DELETE CASCADE,
  CONSTRAINT fk_enquiry_notes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NULL,
  phone VARCHAR(30) NULL,
  subject VARCHAR(255) NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_contact_read (is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(190) NOT NULL,
  status ENUM('active','unsubscribed') NOT NULL DEFAULT 'active',
  source VARCHAR(50) NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_newsletter_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS redirects (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  from_path VARCHAR(500) NOT NULL,
  to_path VARCHAR(500) NOT NULL,
  status_code SMALLINT UNSIGNED NOT NULL DEFAULT 301,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_redirects_from (from_path(255))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS page_seo (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  page_key VARCHAR(60) NOT NULL,
  title_bn VARCHAR(255) NULL,
  title_en VARCHAR(255) NULL,
  description_bn VARCHAR(500) NULL,
  description_en VARCHAR(500) NULL,
  og_image VARCHAR(500) NULL,
  show_intro TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_page_seo_key (page_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(160) NOT NULL,
  title_bn VARCHAR(255) NOT NULL,
  title_en VARCHAR(255) NULL,
  content_bn LONGTEXT NULL,
  content_en LONGTEXT NULL,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'published',
  publish_at DATETIME NULL,
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bookings, invoices and payments (see migrations/005)
CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  invoice_no VARCHAR(24) NULL COMMENT 'Shown to customer and staff, e.g. VC-2612-00012',
  token CHAR(32) NOT NULL COMMENT 'Unguessable key for the customer booking page',
  status ENUM('pending','confirmed','completed','cancelled') NOT NULL DEFAULT 'pending',
  payment_status ENUM('unpaid','partial','paid','refunded') NOT NULL DEFAULT 'unpaid',
  awaiting_payment TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = guest has not paid yet (draft, hidden from pending)',
  item_type VARCHAR(30) NULL,
  item_id INT UNSIGNED NULL,
  item_title VARCHAR(255) NULL,
  item_slug VARCHAR(160) NULL,
  room_id INT UNSIGNED NULL,
  hold_expires_at DATETIME NULL,
  sheet_status ENUM('none','pending','done','failed','conflict') NOT NULL DEFAULT 'none',
  sheet_error VARCHAR(500) NULL,
  destination VARCHAR(160) NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(190) NULL,
  address VARCHAR(255) NULL,
  check_in DATE NULL COMMENT 'Travel / check-in date',
  check_out DATE NULL COMMENT 'Return / check-out date',
  adults SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  children SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  rooms SMALLINT UNSIGNED NULL,
  unit_price DECIMAL(12,2) NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  extras_json TEXT NULL COMMENT 'Extra invoice lines [{label, amount}]',
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  promo_code VARCHAR(40) NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'BDT',
  price_confirmed TINYINT(1) NOT NULL DEFAULT 0 COMMENT '0 = estimate from the website, 1 = confirmed by staff',
  preferred_payment VARCHAR(30) NULL,
  customer_note TEXT NULL,
  internal_note TEXT NULL,
  trip_plan TEXT NULL,
  invoice_template VARCHAR(20) NULL,
  source VARCHAR(30) NOT NULL DEFAULT 'website',
  locale CHAR(2) NOT NULL DEFAULT 'en',
  enquiry_id INT UNSIGNED NULL,
  received_by INT UNSIGNED NULL COMMENT 'Staff who received the booking',
  assigned_to INT UNSIGNED NULL COMMENT 'Reservation officer handling it',
  confirmed_by INT UNSIGNED NULL,
  confirmed_at DATETIME NULL,
  cancelled_reason VARCHAR(255) NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_bookings_room (room_id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_invoice (invoice_no),
  UNIQUE KEY uq_bookings_token (token),
  KEY idx_bookings_status (status, created_at),
  KEY idx_bookings_phone (phone),
  KEY idx_bookings_checkin (check_in),
  CONSTRAINT fk_bookings_received FOREIGN KEY (received_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_assigned FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_confirmed FOREIGN KEY (confirmed_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  method VARCHAR(30) NOT NULL COMMENT 'bkash, nagad, rocket, bank, cash, eps, sslcommerz, other',
  channel ENUM('manual','online') NOT NULL DEFAULT 'manual',
  status ENUM('pending','verified','rejected','initiated','failed','refunded') NOT NULL DEFAULT 'pending',
  trx_id VARCHAR(80) NULL,
  sender VARCHAR(60) NULL COMMENT 'Sender wallet number or bank account name',
  gateway_ref VARCHAR(64) NULL COMMENT 'Our transaction id sent to the gateway',
  gateway_data TEXT NULL COMMENT 'Trimmed verification response from the gateway',
  note VARCHAR(500) NULL,
  submitted_by ENUM('customer','staff','gateway') NOT NULL DEFAULT 'staff',
  recorded_by INT UNSIGNED NULL,
  confirmed_by INT UNSIGNED NULL,
  confirmed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_gateway_ref (gateway_ref),
  KEY idx_payments_booking (booking_id),
  KEY idx_payments_status (status, created_at),
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_recorded FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_confirmed FOREIGN KEY (confirmed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_notes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  note TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_booking_notes (booking_id, created_at),
  CONSTRAINT fk_booking_notes_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_notes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_methods (
  code VARCHAR(30) NOT NULL,
  kind ENUM('manual','online') NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  title_bn VARCHAR(120) NULL,
  title_en VARCHAR(120) NULL,
  instructions_bn TEXT NULL,
  instructions_en TEXT NULL,
  config_json TEXT NULL COMMENT 'Non-secret settings: account number, store id, mode',
  secret_enc TEXT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 006: offers & promo codes, guest memories, expense ledger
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

-- 008: team tasks, task comments, staff status updates
CREATE TABLE IF NOT EXISTS tasks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  details TEXT NULL,
  assigned_to INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  status ENUM('todo','in_progress','done','cancelled') NOT NULL DEFAULT 'todo',
  due_date DATE NULL,
  link_type ENUM('booking','enquiry') NULL COMMENT 'Optional: the booking or enquiry this task is about',
  link_id INT UNSIGNED NULL,
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tasks_assignee (assigned_to, status, due_date),
  KEY idx_tasks_link (link_type, link_id),
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_comments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  task_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  body TEXT NOT NULL,
  kind ENUM('comment','status','assign') NOT NULL DEFAULT 'comment',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_task_comments (task_id, id),
  CONSTRAINT fk_task_comments_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
  CONSTRAINT fk_task_comments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_status (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  presence ENUM('office','field','meeting','on_tour','remote','leave','off') NOT NULL DEFAULT 'office',
  location VARCHAR(160) NULL,
  note VARCHAR(500) NULL COMMENT 'What I am working on',
  task_id INT UNSIGNED NULL,
  lat DECIMAL(9,6) NULL COMMENT 'Only when the staff member chose to share GPS',
  lng DECIMAL(9,6) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_staff_status_user (user_id, id),
  CONSTRAINT fk_staff_status_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_staff_status_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 010: room availability (Google Sheets sync) and instant stay booking
-- Rooms (or cabins) of a resort / houseboat. "units" = how many identical rooms share this row.
CREATE TABLE IF NOT EXISTS property_rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  property_id INT UNSIGNED NOT NULL,
  name_bn VARCHAR(160) NOT NULL,
  name_en VARCHAR(160) NULL,
  sheet_label VARCHAR(160) NULL COMMENT 'How this room is written in the partner sheet',
  units SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  max_guests SMALLINT UNSIGNED NULL,
  price_per_night DECIMAL(12,2) NULL,
  note_bn VARCHAR(255) NULL,
  note_en VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_property_rooms (property_id, is_active, sort_order),
  CONSTRAINT fk_property_rooms_property FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where a property's availability comes from (one Google Sheet tab) and how bookings are written back.
CREATE TABLE IF NOT EXISTS availability_sources (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  property_id INT UNSIGNED NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  spreadsheet_id VARCHAR(120) NOT NULL,
  sheet_name VARCHAR(120) NULL COMMENT 'Tab name; empty = first tab',
  layout ENUM('dates_rows','dates_cols','booking_list') NOT NULL DEFAULT 'dates_rows',
  header_row SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  list_columns VARCHAR(500) NULL COMMENT 'JSON: header names for booking_list (room, check_in, check_out, status)',
  booked_words VARCHAR(255) NULL COMMENT 'Comma list; empty = any non-empty cell is booked',
  free_words VARCHAR(255) NULL COMMENT 'Comma list of words that mean available',
  write_mode ENUM('none','mark_cell','append_row') NOT NULL DEFAULT 'none',
  write_spreadsheet_id VARCHAR(120) NULL COMMENT 'append_row target; empty = same sheet',
  write_sheet_name VARCHAR(120) NULL,
  sync_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  grid_map LONGTEXT NULL COMMENT 'JSON written by the last sync: where each room/date sits in the sheet',
  last_synced_at DATETIME NULL,
  last_ok_at DATETIME NULL,
  last_error VARCHAR(500) NULL,
  last_summary VARCHAR(255) NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_availability_sources_property (property_id),
  CONSTRAINT fk_availability_sources_property FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row = one unit of a room taken for one night. From the sheet (replaced on every sync),
-- from a website booking (held or paid), or blocked by hand in the ERP.
CREATE TABLE IF NOT EXISTS room_blocks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  source ENUM('sheet','booking','manual') NOT NULL,
  booking_id INT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_room_blocks_day (room_id, day),
  KEY idx_room_blocks_booking (booking_id),
  CONSTRAINT fk_room_blocks_room FOREIGN KEY (room_id) REFERENCES property_rooms (id) ON DELETE CASCADE,
  CONSTRAINT fk_room_blocks_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Encrypted integration credentials (Google service account key / API key). Never in settings,
-- which pages read; sealed with PAYMENT_ENCRYPTION_KEY like payment gateway secrets.
CREATE TABLE IF NOT EXISTS app_secrets (
  name VARCHAR(60) NOT NULL,
  sealed TEXT NOT NULL,
  meta VARCHAR(500) NULL COMMENT 'Non-secret JSON, e.g. the service account email',
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===== 011: customer documents, memory ratings (same as database/migrations/011_documents_reviews.sql) =====

-- Files a customer (or staff) uploads for a booking. Stored outside the public upload folder.
CREATE TABLE IF NOT EXISTS booking_documents (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  item_key VARCHAR(60) NOT NULL COMMENT 'Which checklist item (or "other")',
  label VARCHAR(190) NOT NULL COMMENT 'Checklist label at upload time',
  file_path VARCHAR(255) NOT NULL COMMENT 'Relative to the private documents folder',
  original_name VARCHAR(190) NOT NULL,
  mime VARCHAR(60) NOT NULL,
  size INT UNSIGNED NOT NULL,
  uploaded_by ENUM('customer','staff') NOT NULL DEFAULT 'customer',
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_booking_documents (booking_id, item_key),
  CONSTRAINT fk_booking_documents_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_documents_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Document checklist per visa / tour / event (JSON list edited in the ERP), and extra items per booking.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visas' AND COLUMN_NAME = 'doc_items');
SET @s := IF(@c = 0, 'ALTER TABLE visas ADD COLUMN doc_items TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tours' AND COLUMN_NAME = 'doc_items');
SET @s := IF(@c = 0, 'ALTER TABLE tours ADD COLUMN doc_items TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'doc_items');
SET @s := IF(@c = 0, 'ALTER TABLE events ADD COLUMN doc_items TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'doc_items');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN doc_items TEXT NULL COMMENT ''Extra documents requested for this booking (JSON)''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Guest memories double as reviews: optional 1-5 star rating.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'memories' AND COLUMN_NAME = 'rating');
SET @s := IF(@c = 0, 'ALTER TABLE memories ADD COLUMN rating TINYINT UNSIGNED NULL AFTER story', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- 012: recovery PIN marker (ERP_OWNER_PIN)
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pin_env_hash');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN pin_env_hash VARCHAR(255) NULL AFTER pin_hash', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- 013: Room details for resorts and houseboats (photos, video, amenities, description, bed)
-- and bookings that take several rooms at once. Safe to re-run.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'media_json');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN media_json TEXT NULL COMMENT ''JSON [{type: image|video, url}]'' AFTER note_en, ADD COLUMN description_bn TEXT NULL AFTER media_json, ADD COLUMN description_en TEXT NULL AFTER description_bn, ADD COLUMN amenities_bn TEXT NULL COMMENT ''One per line'' AFTER description_en, ADD COLUMN amenities_en TEXT NULL AFTER amenities_bn, ADD COLUMN bed_bn VARCHAR(120) NULL AFTER amenities_en, ADD COLUMN bed_en VARCHAR(120) NULL AFTER bed_bn', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- The rooms of one booking. bookings.room_id keeps the first room (older bookings have only that).
CREATE TABLE IF NOT EXISTS booking_rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  room_id INT UNSIGNED NOT NULL,
  qty SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  price_per_night DECIMAL(12,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_booking_rooms (booking_id, room_id),
  KEY idx_booking_rooms_room (room_id),
  CONSTRAINT fk_booking_rooms_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_rooms_room FOREIGN KEY (room_id) REFERENCES property_rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;



-- Things staff add to a booking with a price and quantity: guide, room cleaning, meals, transport, tickets…
CREATE TABLE IF NOT EXISTS service_catalog (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind ENUM('service','food','transport','ticket','other') NOT NULL DEFAULT 'service',
  name_bn VARCHAR(160) NOT NULL,
  name_en VARCHAR(160) NULL,
  unit_bn VARCHAR(60) NULL COMMENT 'e.g. জন প্রতি, প্লেট',
  unit_en VARCHAR(60) NULL COMMENT 'e.g. per person, plate',
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_service_catalog_kind (kind, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO service_catalog (kind, name_bn, name_en, unit_bn, unit_en, price, sort_order)
SELECT * FROM (
  SELECT 'service' AS k, 'ট্যুর গাইড' AS a, 'Tour guide' AS b, 'দিন' AS c, 'day' AS d, 1500 AS e, 1 AS f UNION ALL
  SELECT 'service', 'রুম ক্লিনিং', 'Room cleaning', 'বার', 'time', 300, 2 UNION ALL
  SELECT 'transport', 'এয়ারপোর্ট পিকআপ', 'Airport pickup', 'ট্রিপ', 'trip', 2500, 3 UNION ALL
  SELECT 'food', 'সকালের নাস্তা', 'Breakfast', 'জন', 'person', 250, 4 UNION ALL
  SELECT 'food', 'দুপুরের খাবার', 'Lunch', 'জন', 'person', 450, 5 UNION ALL
  SELECT 'food', 'রাতের খাবার', 'Dinner', 'জন', 'person', 450, 6 UNION ALL
  SELECT 'food', 'বারবিকিউ', 'BBQ dinner', 'জন', 'person', 900, 7
) seed WHERE NOT EXISTS (SELECT 1 FROM service_catalog);

-- Staff tap "I'm in" when they reach the office and "Leaving" when they go; one row per person per day.
CREATE TABLE IF NOT EXISTS attendance (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  check_in DATETIME NOT NULL,
  check_out DATETIME NULL,
  status ENUM('present','late','half_day','leave','absent') NOT NULL DEFAULT 'present',
  note VARCHAR(255) NULL,
  ip VARCHAR(45) NULL,
  edited_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_attendance_day (user_id, day),
  KEY idx_attendance_day (day),
  CONSTRAINT fk_attendance_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Offer shown as a popup on the website after the logo intro (only one at a time is used: the newest).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'offers' AND COLUMN_NAME = 'show_popup');
SET @s := IF(@c = 0, 'ALTER TABLE offers ADD COLUMN show_popup TINYINT(1) NOT NULL DEFAULT 0 AFTER is_featured', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Questions asked from a package page ("Ask a question") are enquiries of kind 'question'.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enquiries' AND COLUMN_NAME = 'kind' AND COLUMN_TYPE LIKE '%question%');
SET @s := IF(@c = 0, 'ALTER TABLE enquiries MODIFY kind ENUM(''booking'',''custom'',''visa'',''property'',''general'',''question'') NOT NULL DEFAULT ''booking''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- AI assistant (see migrations/016)
-- Any OpenAI-compatible chat API (Gemini, Groq, OpenRouter, Mistral, Cerebras, OpenAI...). Tried in priority order;
-- one that hits its limit or fails is rested for a while and the next one answers.
CREATE TABLE IF NOT EXISTS ai_providers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  label VARCHAR(80) NOT NULL,
  base_url VARCHAR(300) NOT NULL COMMENT 'e.g. https://api.groq.com/openai/v1',
  model VARCHAR(160) NOT NULL,
  key_enc TEXT NULL COMMENT 'API key, encrypted (secret-box)',
  priority INT NOT NULL DEFAULT 10,
  daily_limit INT UNSIGNED NULL COMMENT 'Requests per day we allow ourselves; empty = no own limit',
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  used_day DATE NULL,
  used_today INT UNSIGNED NOT NULL DEFAULT 0,
  ok_count INT UNSIGNED NOT NULL DEFAULT 0,
  fail_count INT UNSIGNED NOT NULL DEFAULT 0,
  cooldown_until DATETIME NULL,
  last_error VARCHAR(500) NULL,
  last_error_at DATETIME NULL,
  last_ok_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_providers_order (is_enabled, priority, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Facts and rules staff "train" the assistant with (policies, payment rules, pickup points...).
CREATE TABLE IF NOT EXISTS ai_knowledge (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_chats (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  chat_key CHAR(32) NOT NULL,
  ip_hash CHAR(64) NULL,
  locale VARCHAR(5) NOT NULL DEFAULT 'bn',
  page VARCHAR(300) NULL,
  messages INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_chats_key (chat_key),
  KEY idx_ai_chats_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  chat_id INT UNSIGNED NOT NULL,
  role ENUM('user','assistant') NOT NULL,
  content TEXT NOT NULL,
  provider VARCHAR(80) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_messages_chat (chat_id, id),
  CONSTRAINT fk_ai_messages_chat FOREIGN KEY (chat_id) REFERENCES ai_chats (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 017: AI assistant takes bookings and payment references, hands chats to staff, learns from staff-written
-- examples, and protects itself (and our API limits) from abuse. Safe to re-run.
SET NAMES utf8mb4;

-- Chats: the booking the assistant created, hand-over to a human, abuse strikes and the guest's contact details.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'booking_id');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN booking_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'guest_name');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN guest_name VARCHAR(120) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'guest_phone');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN guest_phone VARCHAR(20) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'needs_human');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN needs_human TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'handoff_reason');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN handoff_reason VARCHAR(300) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'handled_by');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN handled_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'handled_at');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN handled_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'strikes');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN strikes INT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'flag_reason');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN flag_reason VARCHAR(300) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND INDEX_NAME = 'idx_ai_chats_human');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD KEY idx_ai_chats_human (needs_human, updated_at)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND INDEX_NAME = 'idx_ai_chats_ip');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD KEY idx_ai_chats_ip (ip_hash, created_at)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_messages' AND COLUMN_NAME = 'action');
SET @s := IF(@c = 0, 'ALTER TABLE ai_messages ADD COLUMN action VARCHAR(40) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Knowledge notes get a category so staff can keep facts, policies and the way of talking apart.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_knowledge' AND COLUMN_NAME = 'category');
SET @s := IF(@c = 0, 'ALTER TABLE ai_knowledge ADD COLUMN category VARCHAR(30) NOT NULL DEFAULT ''fact''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Model answers: "when a guest asks this, answer like this". Shown to the model as examples.
CREATE TABLE IF NOT EXISTS ai_examples (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  question VARCHAR(600) NOT NULL,
  answer TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  from_chat_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Blocked guests: by network (hashed IP), phone number or a single chat. Optional expiry.
CREATE TABLE IF NOT EXISTS ai_blocks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind ENUM('ip','phone','chat') NOT NULL,
  value VARCHAR(80) NOT NULL,
  reason VARCHAR(300) NULL,
  auto TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  expires_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_blocks (kind, value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Default playbook: how to talk and how to take a booking. Staff can edit or switch these off in the ERP.
INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'style' AS c, 'How to talk' AS t,
  'Be warm and polite, like a helpful travel agent in Dhaka. In Bengali use natural Bangladeshi Bengali with আপনি. Keep answers short. When a guest is unsure, suggest one or two fitting packages with the starting price and the page link. Ask one question at a time.' AS x, 1 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'How to talk');

INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'booking' AS c, 'Taking a booking in the chat' AS t,
  'When a guest wants to book: 1) find the exact package, resort, houseboat, event or visa in the catalogue; 2) ask for full name, mobile number, travel or check-in date (and check-out for stays), number of adults and children; 3) read the details back and ask the guest to confirm; 4) only after they confirm, create the booking. Prices on the website are starting prices: staff confirm the final price by phone.' AS x, 2 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'Taking a booking in the chat');

INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'booking' AS c, 'Advance payment and transaction ID' AS t,
  'After the booking is created, share our payment numbers exactly as listed under PAYMENT ACCOUNTS. Ask the guest to send the advance with Send Money, then to tell you the payment method, the transaction ID (TrxID), the amount and the number they paid from. Our staff check every payment before confirming; never tell a guest the booking is confirmed.' AS x, 3 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'Advance payment and transaction ID');

INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'rule' AS c, 'When to pass the chat to a person' AS t,
  'Pass the chat to our team when the guest asks for a person, wants a custom or group trip, wants to change or cancel a booking, has a complaint or a refund question, or asks something the website data does not answer.' AS x, 4 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'When to pass the chat to a person');


-- 018: price per person by group size (houseboats), child prices, shared rooms that single guests can join,
-- and daily sales reports from the team. Safe to re-run.
SET NAMES utf8mb4;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'pricing_mode');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN pricing_mode VARCHAR(12) NOT NULL DEFAULT ''room'' COMMENT ''room = price per room per night; person = price per person by group size''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'person_rates');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN person_rates TEXT NULL COMMENT ''JSON [{g: guests in the room, p: price per person per night}]''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'discount_pct');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN discount_pct TINYINT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'child_free_age');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN child_free_age TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'child_reduced_age');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN child_reduced_age TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'child_price');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN child_price DECIMAL(12,2) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'allow_share');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN allow_share TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'share_price');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN share_price DECIMAL(12,2) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'share_kinds');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN share_kinds VARCHAR(40) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'infants');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN infants SMALLINT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'share_kind');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN share_kind VARCHAR(10) NULL COMMENT ''Shared room seats: male, female or mixed''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Seats taken in a shared room: one row per booking per night. A 'slot' is one unit of the room type that a group shares.
CREATE TABLE IF NOT EXISTS room_share_seats (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  room_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  slot SMALLINT UNSIGNED NOT NULL,
  seats SMALLINT UNSIGNED NOT NULL,
  kind VARCHAR(10) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_share_room_day (room_id, day, slot),
  KEY idx_share_booking (booking_id),
  CONSTRAINT fk_share_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_share_room FOREIGN KEY (room_id) REFERENCES property_rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One sales report per team member per day; the month view adds them up.
CREATE TABLE IF NOT EXISTS sales_reports (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  leads INT UNSIGNED NOT NULL DEFAULT 0,
  calls INT UNSIGNED NOT NULL DEFAULT 0,
  bookings_count INT UNSIGNED NOT NULL DEFAULT 0,
  sales_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  collected_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  note TEXT NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sales_reports (user_id, day),
  KEY idx_sales_reports_day (day),
  CONSTRAINT fk_sales_reports_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- 020: houseboat page: decks and cabin positions for the boat layout, onboard details and tags. Safe to re-run.
SET NAMES utf8mb4;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'decks');
SET @s := IF(@c = 0, 'ALTER TABLE properties ADD COLUMN decks TEXT NULL COMMENT ''Houseboat decks: JSON [{name_bn, name_en, note_bn, note_en, front_bn, front_en}]''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'onboard');
SET @s := IF(@c = 0, 'ALTER TABLE properties ADD COLUMN onboard TEXT NULL COMMENT ''Onboard details: JSON [{title_bn, title_en, body_bn, body_en}]''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'tags_bn');
SET @s := IF(@c = 0, 'ALTER TABLE properties ADD COLUMN tags_bn TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'tags_en');
SET @s := IF(@c = 0, 'ALTER TABLE properties ADD COLUMN tags_en TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'deck');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN deck VARCHAR(60) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'side');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN side VARCHAR(10) NULL COMMENT ''left, right or center of the walkway''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'row_no');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN row_no SMALLINT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'room_no');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN room_no VARCHAR(20) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'badge_bn');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN badge_bn VARCHAR(40) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'badge_en');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN badge_en VARCHAR(40) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;


-- 022: booking alerts. Telegram settings (the bot token itself is sealed in app_secrets), phone/desktop push
-- subscriptions per staff device, and each staff member's "seen up to" booking so missed bookings chime on next open.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS notify_settings (
  id TINYINT UNSIGNED NOT NULL,
  telegram_enabled TINYINT(1) NOT NULL DEFAULT 0,
  telegram_chat_ids VARCHAR(500) NULL COMMENT 'Comma separated: a person, a group (-100...) or a channel',
  telegram_staff_bookings TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Also send bookings staff enter in the ERP',
  telegram_bot_name VARCHAR(120) NULL,
  telegram_last_ok_at DATETIME NULL,
  telegram_last_error VARCHAR(500) NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO notify_settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  endpoint VARCHAR(700) NOT NULL,
  endpoint_hash CHAR(64) NOT NULL,
  p256dh VARCHAR(200) NOT NULL,
  auth VARCHAR(100) NOT NULL,
  device VARCHAR(160) NULL,
  fail_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_ok_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_push_endpoint (endpoint_hash),
  KEY idx_push_user (user_id),
  CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'notify_seen_id');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN notify_seen_id INT UNSIGNED NULL COMMENT ''Bookings up to this id were shown to this person''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'alerted_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN alerted_at DATETIME NULL COMMENT ''Telegram / push alert sent''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Telegram delivery is tracked per booking, so a message that failed (or a restart in between) is sent again.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'telegram_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN telegram_at DATETIME NULL, ADD COLUMN telegram_tries TINYINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN telegram_try_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Bookings from before this version are not sent again.
UPDATE bookings SET telegram_at = created_at WHERE telegram_at IS NULL AND telegram_tries = 0;

-- Payment screenshot sent by the guest (a private file in booking_documents).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'booking_payments' AND COLUMN_NAME = 'proof_doc_id');
SET @s := IF(@c = 0, 'ALTER TABLE booking_payments ADD COLUMN proof_doc_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Day-long trips (same check-in and check-out): a room's own day rate. Empty = one night's price.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'day_price');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN day_price DECIMAL(12,2) NULL COMMENT ''Same-day trip: per room, or per person when priced per person''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Smallest first payment: a package can have its own (0 = any amount, 100 = full payment such as tickets). NULL = automatic:
-- foreign packages use Settings (50%), tickets 100%, everything else any amount. A booking can override it.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tours' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE tours ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE events ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visas' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE visas ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE properties ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- The moment a booking reached staff (guest paid, or staff entered it), the stay itself and the customer's invoice.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'submitted_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN submitted_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_in_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_in_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_in_by');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_in_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_out_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_out_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_out_by');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_out_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checkout_staff');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checkout_staff INT UNSIGNED NULL COMMENT ''Staff member who does the check-out''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'invoice_released_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN invoice_released_at DATETIME NULL COMMENT ''Customer may see the invoice from then on''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'invoice_released_by');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN invoice_released_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'invoice_mailed_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN invoice_mailed_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
UPDATE bookings SET submitted_at = created_at WHERE submitted_at IS NULL AND awaiting_payment = 0;
-- Bookings already paid in full keep the invoice their guest could see before.
UPDATE bookings SET invoice_released_at = NOW() WHERE invoice_released_at IS NULL AND payment_status = 'paid';

-- What the guest typed, when the amount really received turned out different.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'booking_payments' AND COLUMN_NAME = 'claimed_amount');
SET @s := IF(@c = 0, 'ALTER TABLE booking_payments ADD COLUMN claimed_amount DECIMAL(12,2) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- One list of things staff must hear about: new paid bookings and payments (everyone who works on bookings), and work given to one person.
CREATE TABLE IF NOT EXISTS staff_alerts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind VARCHAR(20) NOT NULL COMMENT 'booking, payment, assign, task, task_update',
  user_id INT UNSIGNED NULL COMMENT 'NULL = everyone who works on bookings',
  actor_id INT UNSIGNED NULL COMMENT 'Not shown to the person who caused it',
  booking_id INT UNSIGNED NULL,
  title VARCHAR(255) NULL,
  body VARCHAR(500) NULL,
  url VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_staff_alerts_user (user_id, id),
  KEY idx_staff_alerts_booking (booking_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'alert_seen_id');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN alert_seen_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Attendance: where the person was, and automatic clock-out.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_lat');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_lat DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_lng');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_lng DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_distance');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_distance INT UNSIGNED NULL COMMENT ''Metres from the office''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_range');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_range TINYINT(1) NULL COMMENT ''1 inside, 0 outside, NULL office not set''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_lat');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_lat DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_lng');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_lng DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_distance');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_distance INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_range');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_range TINYINT(1) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'auto_out');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN auto_out TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1 = clocked out by the system''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'outside_since');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN outside_since DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'last_seen_at');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN last_seen_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'last_distance');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN last_distance INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
ALTER TABLE attendance MODIFY status ENUM('present','late','half_day','leave','absent','outside') NOT NULL DEFAULT 'present';

-- Task updates: as many as needed, each with progress.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress');
SET @s := IF(@c = 0, 'ALTER TABLE tasks ADD COLUMN progress TINYINT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'task_comments' AND COLUMN_NAME = 'progress');
SET @s := IF(@c = 0, 'ALTER TABLE task_comments ADD COLUMN progress TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
UPDATE tasks SET progress = 100 WHERE status = 'done' AND progress = 0;

-- 026: dream tour requests, tour plans / quotations, and sections per staff member.

-- Sections picked by hand for a person (JSON list, NULL = the usual ones for the role) and the sections
-- the super admin lets this person open for others.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'sections');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN sections TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'grants');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN `grants` TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- A trip the guest put together on the website, or one staff typed in from WhatsApp, phone or the office.
CREATE TABLE IF NOT EXISTS tour_requests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  reference VARCHAR(20) NOT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'website' COMMENT 'website, whatsapp, phone, facebook, office',
  region VARCHAR(15) NULL COMMENT 'domestic, international',
  status VARCHAR(20) NOT NULL DEFAULT 'new' COMMENT 'new, planning, offered, won, closed',
  locale CHAR(2) NOT NULL DEFAULT 'bn',
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(190) NULL,
  group_type VARCHAR(20) NULL COMMENT 'couple, family, friends, office, solo',
  couples SMALLINT UNSIGNED NULL,
  adults SMALLINT UNSIGNED NOT NULL DEFAULT 2,
  children SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  boarding VARCHAR(160) NULL COMMENT 'Where they start from',
  stops TEXT NULL COMMENT 'JSON [{place, nights}]',
  start_date DATE NULL,
  flexible TINYINT(1) NOT NULL DEFAULT 0,
  transport VARCHAR(255) NULL COMMENT 'JSON list',
  air_ticket VARCHAR(10) NULL COMMENT 'with, without (trips abroad)',
  stay_class VARCHAR(20) NULL COMMENT 'budget, standard, premium, luxury',
  rooms SMALLINT UNSIGNED NULL,
  stay_wish VARCHAR(255) NULL COMMENT 'A resort or kind of room they want',
  meals VARCHAR(20) NULL COMMENT 'all, breakfast, none, unsure',
  wishes TEXT NULL COMMENT 'JSON list of things to do',
  budget DECIMAL(12,2) NULL,
  budget_per VARCHAR(10) NOT NULL DEFAULT 'person' COMMENT 'person, total',
  message TEXT NULL,
  assigned_to INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  booking_id INT UNSIGNED NULL,
  telegram_at DATETIME NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tour_requests_ref (reference),
  KEY idx_tour_requests_status (status, id),
  KEY idx_tour_requests_assigned (assigned_to),
  KEY idx_tour_requests_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tour_request_notes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  note TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tour_request_notes (request_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tour plan / quotation. Everything the guest reads is in data (JSON), so staff can change any word or price.
CREATE TABLE IF NOT EXISTS tour_plans (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  plan_no VARCHAR(20) NOT NULL,
  token CHAR(32) NOT NULL COMMENT 'Private link for the guest',
  request_id INT UNSIGNED NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' COMMENT 'draft, sent, accepted, closed',
  lang CHAR(2) NOT NULL DEFAULT 'bn',
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL DEFAULT '',
  title VARCHAR(200) NOT NULL,
  data LONGTEXT NOT NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  valid_until DATE NULL,
  booking_id INT UNSIGNED NULL,
  sent_at DATETIME NULL,
  viewed_at DATETIME NULL,
  accepted_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tour_plans_no (plan_no),
  UNIQUE KEY uq_tour_plans_token (token),
  KEY idx_tour_plans_request (request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Prices staff saved while making a plan, to pick again next time.
CREATE TABLE IF NOT EXISTS plan_prices (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  grp VARCHAR(20) NOT NULL COMMENT 'stay, transport, food, activity, other',
  title VARCHAR(200) NOT NULL,
  note VARCHAR(255) NULL,
  unit VARCHAR(20) NOT NULL DEFAULT 'person',
  rate DECIMAL(12,2) NOT NULL DEFAULT 0,
  cost DECIMAL(12,2) NULL,
  created_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_plan_prices (grp, title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Homepage section, right after the domestic tours.
INSERT INTO home_sections (section_key, sort_order, is_visible, heading_bn, heading_en, subheading_bn, subheading_en, button_label_bn, button_label_en, button_url)
SELECT 'dream_tour', COALESCE((SELECT x.sort_order FROM (SELECT sort_order FROM home_sections WHERE section_key = 'domestic_tours') x), 50) + 5, 1,
  'আপনার স্বপ্নের ট্যুর, আপনার মতো করে', 'Your dream trip, planned your way',
  'কোথায় যাবেন, কয় রাত থাকবেন, কীভাবে যাবেন, কেমন রিসোর্ট চান: শুধু বলে দিন। আমরা দিনভিত্তিক প্ল্যান আর খরচের হিসাব বানিয়ে পাঠাব।',
  'Tell us where, how many nights, how you want to travel and what kind of resort you like. We send back a day-by-day plan with the full cost.',
  'নিজের ট্যুর সাজান', 'Plan my trip', '/plan-trip'
FROM (SELECT 1) one WHERE NOT EXISTS (SELECT 1 FROM home_sections WHERE section_key = 'dream_tour');

-- 027: staff ask for a new PIN / password, and packages on tours.
-- Staff who forgot their PIN or password ask the super admin for a new one.
CREATE TABLE IF NOT EXISTS reset_requests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  note VARCHAR(255) NULL COMMENT 'What the person wrote',
  via VARCHAR(10) NOT NULL DEFAULT 'login' COMMENT 'login = from the sign-in page, account = while signed in',
  status VARCHAR(10) NOT NULL DEFAULT 'pending' COMMENT 'pending, done, declined',
  ip VARCHAR(45) NULL,
  handled_by INT UNSIGNED NULL,
  handled_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reset_requests_status (status, id),
  KEY idx_reset_requests_user (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Packages of a tour (Standard, Deluxe, 4 star hotel ...), each with its own price, shown like rooms on the tour page.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tours' AND COLUMN_NAME = 'packages');
SET @s := IF(@c = 0, 'ALTER TABLE tours ADD COLUMN packages LONGTEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- 028: website visitors, who received a payment, handing in and checking tasks.
-- One row per page a visitor opened on the website (own counter, no outside service). Bots and signed-in staff are not written.
CREATE TABLE IF NOT EXISTS site_visits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  view_key CHAR(16) NOT NULL COMMENT 'Made by the browser, so a repeated message never counts twice',
  visitor CHAR(16) NOT NULL COMMENT 'Random id kept in the visitor''s browser',
  entry TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = first page of a visit (nothing in the 30 minutes before)',
  path VARCHAR(255) NOT NULL,
  locale CHAR(2) NOT NULL DEFAULT 'en',
  source VARCHAR(80) NULL COMMENT 'Where the visit came from, on entry rows',
  device VARCHAR(10) NOT NULL DEFAULT 'computer',
  browser VARCHAR(30) NULL,
  os VARCHAR(30) NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_site_visits_view (view_key),
  KEY idx_site_visits_time (created_at, visitor),
  KEY idx_site_visits_live (last_seen_at),
  KEY idx_site_visits_visitor (visitor, created_at),
  KEY idx_site_visits_ip (ip, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Who took the money. Old rows: the person who wrote it down, or who checked the guest's own payment.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'booking_payments' AND COLUMN_NAME = 'received_by');
SET @s := IF(@c = 0, 'ALTER TABLE booking_payments ADD COLUMN received_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @s := IF(@c = 0, 'UPDATE booking_payments SET received_by = IF(submitted_by = ''staff'', COALESCE(recorded_by, confirmed_by), IF(status = ''verified'', confirmed_by, NULL)), updated_at = updated_at WHERE received_by IS NULL AND submitted_by <> ''gateway''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Tasks: which part of the office the work belongs to, and handing work in for a check.
ALTER TABLE tasks MODIFY COLUMN status ENUM('todo','in_progress','review','done','cancelled') NOT NULL DEFAULT 'todo';
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'area');
SET @s := IF(@c = 0, 'ALTER TABLE tasks ADD COLUMN area VARCHAR(20) NULL, ADD COLUMN submitted_at DATETIME NULL, ADD COLUMN reviewed_by INT UNSIGNED NULL, ADD COLUMN reviewed_at DATETIME NULL, ADD COLUMN sent_back SMALLINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN fix_note TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Leads a staff member wrote down themselves (WhatsApp, phone, Facebook).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enquiries' AND COLUMN_NAME = 'created_by');
SET @s := IF(@c = 0, 'ALTER TABLE enquiries ADD COLUMN created_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Visa: what the fee is made of, line by line.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visas' AND COLUMN_NAME = 'fee_items');
SET @s := IF(@c = 0, 'ALTER TABLE visas ADD COLUMN fee_items TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Air ticket requests: babies under 2 years are counted on their own.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enquiries' AND COLUMN_NAME = 'infants');
SET @s := IF(@c = 0, 'ALTER TABLE enquiries ADD COLUMN infants SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER children', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
