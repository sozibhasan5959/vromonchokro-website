SET NAMES utf8mb4;

-- Day-long trips (same check-in and check-out): a room's own day rate. Empty = one night's price.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_rooms' AND COLUMN_NAME = 'day_price');
SET @s := IF(@c = 0, 'ALTER TABLE property_rooms ADD COLUMN day_price DECIMAL(12,2) NULL COMMENT ''Same-day trip: per room, or per person when priced per person''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
