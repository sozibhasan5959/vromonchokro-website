SET NAMES utf8mb4;

-- Telegram delivery is tracked per booking, so a message that failed (or a restart in between) is sent again.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'telegram_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN telegram_at DATETIME NULL, ADD COLUMN telegram_tries TINYINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN telegram_try_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Bookings from before this version are not sent again.
UPDATE bookings SET telegram_at = created_at WHERE telegram_at IS NULL AND telegram_tries = 0;

-- Payment screenshot sent by the guest (a private file in booking_documents).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'booking_payments' AND COLUMN_NAME = 'proof_doc_id');
SET @s := IF(@c = 0, 'ALTER TABLE booking_payments ADD COLUMN proof_doc_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Payment instructions that were never edited: a screenshot is enough now, and merchant numbers do not take "Send Money".
UPDATE payment_methods SET instructions_bn = 'আমাদের বিকাশ নম্বরে টাকা পাঠিয়ে নিচে স্ক্রিনশট বা ট্রানজেকশন আইডি দিন।' WHERE code = 'bkash' AND instructions_bn = 'আমাদের বিকাশ নম্বরে Send Money করুন, তারপর নিচে ট্রানজেকশন আইডি দিন।';
UPDATE payment_methods SET instructions_en = 'Send the money to our bKash number, then add a screenshot or the transaction ID below.' WHERE code = 'bkash' AND instructions_en = 'Send Money to our bKash number, then enter the transaction ID below.';
UPDATE payment_methods SET instructions_bn = 'আমাদের নগদ নম্বরে টাকা পাঠিয়ে নিচে স্ক্রিনশট বা ট্রানজেকশন আইডি দিন।' WHERE code = 'nagad' AND instructions_bn = 'আমাদের নগদ নম্বরে Send Money করুন, তারপর নিচে ট্রানজেকশন আইডি দিন।';
UPDATE payment_methods SET instructions_en = 'Send the money to our Nagad number, then add a screenshot or the transaction ID below.' WHERE code = 'nagad' AND instructions_en = 'Send Money to our Nagad number, then enter the transaction ID below.';
UPDATE payment_methods SET instructions_bn = 'আমাদের রকেট নম্বরে টাকা পাঠিয়ে নিচে স্ক্রিনশট বা ট্রানজেকশন আইডি দিন।' WHERE code = 'rocket' AND instructions_bn = 'আমাদের রকেট নম্বরে টাকা পাঠান, তারপর নিচে ট্রানজেকশন আইডি দিন।';
UPDATE payment_methods SET instructions_en = 'Send the money to our Rocket number, then add a screenshot or the transaction ID below.' WHERE code = 'rocket' AND instructions_en = 'Send money to our Rocket number, then enter the transaction ID below.';
