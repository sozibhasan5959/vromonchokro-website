-- 010: Room availability for resorts and houseboats, synced from partner Google Sheets,
-- with instant booking (hold → online payment → confirmed → written back to the sheet).
-- Safe to re-run.
SET NAMES utf8mb4;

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

-- Bookings: which room, how long the website holds it unpaid, and the sheet write-back state.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'room_id');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN room_id INT UNSIGNED NULL AFTER item_slug, ADD COLUMN hold_expires_at DATETIME NULL AFTER room_id, ADD COLUMN sheet_status ENUM(''none'',''pending'',''done'',''failed'',''conflict'') NOT NULL DEFAULT ''none'' AFTER hold_expires_at, ADD COLUMN sheet_error VARCHAR(500) NULL AFTER sheet_status, ADD KEY idx_bookings_room (room_id)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
