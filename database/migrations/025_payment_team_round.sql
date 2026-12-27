SET NAMES utf8mb4;

-- Smallest first payment: a package can have its own (0 = any amount, 100 = full payment such as tickets). NULL = automatic:
-- foreign packages use Settings (50%), tickets 100%, everything else any amount. A booking can override it.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tours' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE tours ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE events ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visas' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE visas ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE properties ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'min_pay_percent');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN min_pay_percent TINYINT UNSIGNED NULL COMMENT ''Smallest first payment in %, NULL = automatic''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- The moment a booking reached staff (guest paid, or staff entered it), the stay itself and the customer's invoice.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'submitted_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN submitted_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_in_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_in_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_in_by');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_in_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_out_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_out_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checked_out_by');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checked_out_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'checkout_staff');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN checkout_staff INT UNSIGNED NULL COMMENT ''Staff member who does the check-out''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'invoice_released_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN invoice_released_at DATETIME NULL COMMENT ''Customer may see the invoice from then on''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'invoice_released_by');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN invoice_released_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'invoice_mailed_at');
SET @s := IF(@c = 0, 'ALTER TABLE bookings ADD COLUMN invoice_mailed_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
UPDATE bookings SET submitted_at = created_at WHERE submitted_at IS NULL AND awaiting_payment = 0;
-- Bookings already paid in full keep the invoice their guest could see before.
UPDATE bookings SET invoice_released_at = NOW() WHERE invoice_released_at IS NULL AND payment_status = 'paid';

-- What the guest typed, when the amount really received turned out different.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'booking_payments' AND COLUMN_NAME = 'claimed_amount');
SET @s := IF(@c = 0, 'ALTER TABLE booking_payments ADD COLUMN claimed_amount DECIMAL(12,2) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- One list of things staff must hear about: new paid bookings and payments (everyone who works on bookings), and work given to one person.
CREATE TABLE IF NOT EXISTS staff_alerts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind VARCHAR(20) NOT NULL COMMENT 'booking, payment, assign, task, task_update',
  user_id INT UNSIGNED NULL COMMENT 'NULL = everyone who works on bookings',
  actor_id INT UNSIGNED NULL COMMENT 'Not shown to the person who caused it',
  booking_id INT UNSIGNED NULL,
  title VARCHAR(255) NULL,
  body VARCHAR(500) NULL,
  url VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_staff_alerts_user (user_id, id),
  KEY idx_staff_alerts_booking (booking_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'alert_seen_id');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN alert_seen_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Attendance: where the person was, and automatic clock-out.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_lat');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_lat DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_lng');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_lng DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_distance');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_distance INT UNSIGNED NULL COMMENT ''Metres from the office''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'in_range');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN in_range TINYINT(1) NULL COMMENT ''1 inside, 0 outside, NULL office not set''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_lat');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_lat DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_lng');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_lng DECIMAL(10,7) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_distance');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_distance INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'out_range');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN out_range TINYINT(1) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'auto_out');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN auto_out TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1 = clocked out by the system''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'outside_since');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN outside_since DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'last_seen_at');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN last_seen_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'last_distance');
SET @s := IF(@c = 0, 'ALTER TABLE attendance ADD COLUMN last_distance INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
ALTER TABLE attendance MODIFY status ENUM('present','late','half_day','leave','absent','outside') NOT NULL DEFAULT 'present';

-- Task updates: as many as needed, each with progress.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress');
SET @s := IF(@c = 0, 'ALTER TABLE tasks ADD COLUMN progress TINYINT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'task_comments' AND COLUMN_NAME = 'progress');
SET @s := IF(@c = 0, 'ALTER TABLE task_comments ADD COLUMN progress TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
UPDATE tasks SET progress = 100 WHERE status = 'done' AND progress = 0;
