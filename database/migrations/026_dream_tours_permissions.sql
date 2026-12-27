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
  status VARCHAR(20) NOT NULL DEFAULT 'new' COMMENT 'new, planning, offered, won, closed',
  locale CHAR(2) NOT NULL DEFAULT 'bn',
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(190) NULL,
  group_type VARCHAR(20) NULL COMMENT 'couple, family, friends, office, solo',
  adults SMALLINT UNSIGNED NOT NULL DEFAULT 2,
  children SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  boarding VARCHAR(160) NULL COMMENT 'Where they start from',
  stops TEXT NULL COMMENT 'JSON [{place, nights}]',
  start_date DATE NULL,
  flexible TINYINT(1) NOT NULL DEFAULT 0,
  transport VARCHAR(255) NULL COMMENT 'JSON list',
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
  KEY idx_tour_requests_assigned (assigned_to)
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
