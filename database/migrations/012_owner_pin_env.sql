-- Recovery PIN from the ERP_OWNER_PIN environment variable (see src/lib/server/owner-pin.ts).
-- bcrypt hash of the last value applied, so the same value is applied only once and a PIN
-- changed later in ERP > My account is not overwritten on the next restart.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pin_env_hash');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN pin_env_hash VARCHAR(255) NULL AFTER pin_hash', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
