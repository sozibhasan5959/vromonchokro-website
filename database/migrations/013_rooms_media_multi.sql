-- 013: Room details for resorts and houseboats (photos, video, amenities, description, bed)
-- and bookings that take several rooms at once. Safe to re-run.
SET NAMES utf8mb4;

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
