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
