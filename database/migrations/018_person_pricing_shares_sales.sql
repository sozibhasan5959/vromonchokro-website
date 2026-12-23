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
