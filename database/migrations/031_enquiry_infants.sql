-- Air ticket requests: babies under 2 years are counted on their own.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enquiries' AND COLUMN_NAME = 'infants');
SET @s := IF(@c = 0, 'ALTER TABLE enquiries ADD COLUMN infants SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER children', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
