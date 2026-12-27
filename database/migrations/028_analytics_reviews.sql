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
