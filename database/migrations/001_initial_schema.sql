-- VromonChokro CMS: initial schema
-- MySQL 8.0+ / MariaDB 10.6+ (Hostinger). utf8mb4 throughout for Bengali text.
-- Non-destructive: every statement uses IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin','admin','editor','support') NOT NULL DEFAULT 'editor',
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
  mime VARCHAR(100) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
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
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','scheduled','archived') NOT NULL DEFAULT 'published',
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
  seo_title_bn VARCHAR(255) NULL, seo_title_en VARCHAR(255) NULL,
  seo_description_bn VARCHAR(500) NULL, seo_description_en VARCHAR(500) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
