-- Column from the first ERP_OWNER_PIN design (copied the PIN into the database at start-up).
-- No longer used: ERP_OWNER_PIN is now checked on every sign-in (src/lib/server/owner-pin.ts).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pin_env_hash');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN pin_env_hash VARCHAR(255) NULL AFTER pin_hash', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
