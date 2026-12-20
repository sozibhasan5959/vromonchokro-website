-- 015: Website bookings wait for payment before they reach staff as "pending". Safe to re-run.
SET NAMES utf8mb4;

-- 1 = the guest filled the form but has not paid (or reported a payment) yet. Hidden from pending counts.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'awaiting_payment');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN awaiting_payment TINYINT(1) NOT NULL DEFAULT 0 AFTER payment_status', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
