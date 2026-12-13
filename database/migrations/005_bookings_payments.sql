-- 005: Bookings, invoices, payments, payment methods and staff roles.
-- Safe to re-run: CREATE TABLE IF NOT EXISTS, guarded ALTERs and INSERT IGNORE.
-- Import in phpMyAdmin (Import tab) after 001-004.
SET NAMES utf8mb4;

-- Staff roles: reservations (bookings and enquiries) and accounts (payments). Existing roles are kept.
ALTER TABLE users MODIFY role ENUM('super_admin','admin','editor','support','reservations','accounts') NOT NULL DEFAULT 'editor';

-- Optional staff phone and job title.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'phone');
SET @s := IF(@c = 0, 'ALTER TABLE users ADD COLUMN phone VARCHAR(30) NULL AFTER email, ADD COLUMN job_title VARCHAR(80) NULL AFTER phone', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  invoice_no VARCHAR(24) NULL COMMENT 'Shown to customer and staff, e.g. VC-2612-00012',
  token CHAR(32) NOT NULL COMMENT 'Unguessable key for the customer booking page',
  status ENUM('pending','confirmed','completed','cancelled') NOT NULL DEFAULT 'pending',
  payment_status ENUM('unpaid','partial','paid','refunded') NOT NULL DEFAULT 'unpaid',
  item_type VARCHAR(30) NULL,
  item_id INT UNSIGNED NULL,
  item_title VARCHAR(255) NULL,
  item_slug VARCHAR(160) NULL,
  destination VARCHAR(160) NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(190) NULL,
  address VARCHAR(255) NULL,
  check_in DATE NULL COMMENT 'Travel / check-in date',
  check_out DATE NULL COMMENT 'Return / check-out date',
  adults SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  children SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  rooms SMALLINT UNSIGNED NULL,
  unit_price DECIMAL(12,2) NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  extras_json TEXT NULL COMMENT 'Extra invoice lines [{label, amount}]',
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'BDT',
  price_confirmed TINYINT(1) NOT NULL DEFAULT 0 COMMENT '0 = estimate from the website, 1 = confirmed by staff',
  preferred_payment VARCHAR(30) NULL,
  customer_note TEXT NULL,
  internal_note TEXT NULL,
  invoice_template VARCHAR(20) NULL,
  source VARCHAR(30) NOT NULL DEFAULT 'website',
  locale CHAR(2) NOT NULL DEFAULT 'en',
  enquiry_id INT UNSIGNED NULL,
  received_by INT UNSIGNED NULL COMMENT 'Staff who received the booking',
  assigned_to INT UNSIGNED NULL COMMENT 'Reservation officer handling it',
  confirmed_by INT UNSIGNED NULL,
  confirmed_at DATETIME NULL,
  cancelled_reason VARCHAR(255) NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_invoice (invoice_no),
  UNIQUE KEY uq_bookings_token (token),
  KEY idx_bookings_status (status, created_at),
  KEY idx_bookings_phone (phone),
  KEY idx_bookings_checkin (check_in),
  CONSTRAINT fk_bookings_received FOREIGN KEY (received_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_assigned FOREIGN KEY (assigned_to) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_confirmed FOREIGN KEY (confirmed_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_bookings_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  method VARCHAR(30) NOT NULL COMMENT 'bkash, nagad, rocket, bank, cash, eps, sslcommerz, other',
  channel ENUM('manual','online') NOT NULL DEFAULT 'manual',
  status ENUM('pending','verified','rejected','initiated','failed','refunded') NOT NULL DEFAULT 'pending',
  trx_id VARCHAR(80) NULL,
  sender VARCHAR(60) NULL COMMENT 'Sender wallet number or bank account name',
  gateway_ref VARCHAR(64) NULL COMMENT 'Our transaction id sent to the gateway',
  gateway_data TEXT NULL COMMENT 'Trimmed verification response from the gateway',
  note VARCHAR(500) NULL,
  submitted_by ENUM('customer','staff','gateway') NOT NULL DEFAULT 'staff',
  recorded_by INT UNSIGNED NULL,
  confirmed_by INT UNSIGNED NULL,
  confirmed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_gateway_ref (gateway_ref),
  KEY idx_payments_booking (booking_id),
  KEY idx_payments_status (status, created_at),
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_recorded FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_confirmed FOREIGN KEY (confirmed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_notes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  note TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_booking_notes (booking_id, created_at),
  CONSTRAINT fk_booking_notes_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_notes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Payment methods shown to customers. Gateway secrets are stored AES-256-GCM encrypted (secret_enc)
-- with the PAYMENT_ENCRYPTION_KEY environment variable; they are never sent to the browser.
CREATE TABLE IF NOT EXISTS payment_methods (
  code VARCHAR(30) NOT NULL,
  kind ENUM('manual','online') NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  title_bn VARCHAR(120) NULL,
  title_en VARCHAR(120) NULL,
  instructions_bn TEXT NULL,
  instructions_en TEXT NULL,
  config_json TEXT NULL COMMENT 'Non-secret settings: account number, store id, mode',
  secret_enc TEXT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO payment_methods (code, kind, is_enabled, sort_order, title_bn, title_en, instructions_bn, instructions_en, config_json) VALUES
('bkash', 'manual', 0, 1, 'বিকাশ', 'bKash', 'আমাদের বিকাশ নম্বরে Send Money করুন, তারপর নিচে ট্রানজেকশন আইডি দিন।', 'Send Money to our bKash number, then enter the transaction ID below.', '{"account_no":"","account_type":"Personal"}'),
('nagad', 'manual', 0, 2, 'নগদ', 'Nagad', 'আমাদের নগদ নম্বরে Send Money করুন, তারপর নিচে ট্রানজেকশন আইডি দিন।', 'Send Money to our Nagad number, then enter the transaction ID below.', '{"account_no":"","account_type":"Personal"}'),
('rocket', 'manual', 0, 3, 'রকেট', 'Rocket', 'আমাদের রকেট নম্বরে টাকা পাঠান, তারপর নিচে ট্রানজেকশন আইডি দিন।', 'Send money to our Rocket number, then enter the transaction ID below.', '{"account_no":"","account_type":"Personal"}'),
('bank', 'manual', 0, 4, 'ব্যাংক ট্রান্সফার', 'Bank transfer', 'নিচের অ্যাকাউন্টে টাকা জমা দিয়ে রেফারেন্সে ইনভয়েস নম্বর লিখুন।', 'Deposit or transfer to the account below and write the invoice number as the reference.', '{"bank_name":"","account_name":"","account_no":"","branch":"","routing_no":""}'),
('cash', 'manual', 1, 5, 'অফিসে নগদ', 'Cash at office', 'আমাদের অফিসে এসে নগদে পরিশোধ করতে পারেন।', 'You can pay in cash at our office.', '{}'),
('eps', 'online', 0, 10, 'EPS অনলাইন পেমেন্ট', 'EPS online payment', 'কার্ড, বিকাশ, নগদ বা ইন্টারনেট ব্যাংকিং দিয়ে অনলাইনে পরিশোধ করুন।', 'Pay online by card, mobile wallet or internet banking.', '{"mode":"sandbox","merchant_id":"","store_id":"","username":""}'),
('sslcommerz', 'online', 0, 11, 'SSLCommerz অনলাইন পেমেন্ট', 'SSLCommerz online payment', 'কার্ড, বিকাশ, নগদ বা ইন্টারনেট ব্যাংকিং দিয়ে অনলাইনে পরিশোধ করুন।', 'Pay online by card, mobile wallet or internet banking.', '{"mode":"sandbox","store_id":""}');

-- Invoice and booking defaults (editable in ERP > Settings).
INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
('invoice', '{"template":"classic","paper":"A4","copies":"both","logo":"","show_payment_methods":true,"terms_en":"Booking is confirmed only after our team confirms availability and the advance payment is received. Cancellation and refund follow the package policy.","terms_bn":"আমাদের টিম প্রাপ্যতা নিশ্চিত করার পর এবং অগ্রিম পেমেন্ট পাওয়ার পরই বুকিং কনফার্ম হবে। বাতিল ও রিফান্ড প্যাকেজের নীতিমালা অনুযায়ী হবে।","footer_en":"Thank you for travelling with us.","footer_bn":"আমাদের সাথে ভ্রমণের জন্য ধন্যবাদ।","signature_label":"Authorised signature"}'),
('booking', '{"enabled":true,"advance_percent":"30","online_pay_before_confirm":false}');
