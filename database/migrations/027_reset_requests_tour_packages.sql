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
