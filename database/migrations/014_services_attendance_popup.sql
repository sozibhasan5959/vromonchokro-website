-- 014: Service & food catalogue for bookings, staff self attendance, offer popup. Safe to re-run.
SET NAMES utf8mb4;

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

-- The new "Signature" invoice becomes the default (only where the old default "classic" was still set).
UPDATE settings SET setting_value = REPLACE(setting_value, '"template":"classic"', '"template":"signature"') WHERE setting_key = 'invoice';
