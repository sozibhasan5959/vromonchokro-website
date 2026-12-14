-- 011: customer documents (passport copy, photo, ...) and star ratings on guest memories.
-- Safe to re-run. Applied automatically when the app starts (see src/instrumentation.ts).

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
