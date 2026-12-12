-- ERP PIN sign-in: an optional second credential per user, stored only as a bcrypt hash.
-- Written with a guarded PREPARE so it runs on both MySQL 8 and MariaDB and is safe to re-run.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pin_hash');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN pin_hash VARCHAR(255) NULL AFTER password_hash', 'SELECT 1');
PREPARE st FROM @s;
EXECUTE st;
DEALLOCATE PREPARE st;
