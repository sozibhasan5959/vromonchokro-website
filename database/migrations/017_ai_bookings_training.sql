-- 017: AI assistant takes bookings and payment references, hands chats to staff, learns from staff-written
-- examples, and protects itself (and our API limits) from abuse. Safe to re-run.
SET NAMES utf8mb4;

-- Chats: the booking the assistant created, hand-over to a human, abuse strikes and the guest's contact details.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'booking_id');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN booking_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'guest_name');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN guest_name VARCHAR(120) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'guest_phone');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN guest_phone VARCHAR(20) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'needs_human');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN needs_human TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'handoff_reason');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN handoff_reason VARCHAR(300) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'handled_by');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN handled_by INT UNSIGNED NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'handled_at');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN handled_at DATETIME NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'strikes');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN strikes INT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND COLUMN_NAME = 'flag_reason');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD COLUMN flag_reason VARCHAR(300) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND INDEX_NAME = 'idx_ai_chats_human');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD KEY idx_ai_chats_human (needs_human, updated_at)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
SET @c := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_chats' AND INDEX_NAME = 'idx_ai_chats_ip');
SET @s := IF(@c = 0, 'ALTER TABLE ai_chats ADD KEY idx_ai_chats_ip (ip_hash, created_at)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_messages' AND COLUMN_NAME = 'action');
SET @s := IF(@c = 0, 'ALTER TABLE ai_messages ADD COLUMN action VARCHAR(40) NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Knowledge notes get a category so staff can keep facts, policies and the way of talking apart.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_knowledge' AND COLUMN_NAME = 'category');
SET @s := IF(@c = 0, 'ALTER TABLE ai_knowledge ADD COLUMN category VARCHAR(30) NOT NULL DEFAULT ''fact''', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Model answers: "when a guest asks this, answer like this". Shown to the model as examples.
CREATE TABLE IF NOT EXISTS ai_examples (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  question VARCHAR(600) NOT NULL,
  answer TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  from_chat_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Blocked guests: by network (hashed IP), phone number or a single chat. Optional expiry.
CREATE TABLE IF NOT EXISTS ai_blocks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind ENUM('ip','phone','chat') NOT NULL,
  value VARCHAR(80) NOT NULL,
  reason VARCHAR(300) NULL,
  auto TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  expires_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_blocks (kind, value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Default playbook: how to talk and how to take a booking. Staff can edit or switch these off in the ERP.
INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'style' AS c, 'How to talk' AS t,
  'Be warm and polite, like a helpful travel agent in Dhaka. In Bengali use natural Bangladeshi Bengali with আপনি. Keep answers short. When a guest is unsure, suggest one or two fitting packages with the starting price and the page link. Ask one question at a time.' AS x, 1 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'How to talk');

INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'booking' AS c, 'Taking a booking in the chat' AS t,
  'When a guest wants to book: 1) find the exact package, resort, houseboat, event or visa in the catalogue; 2) ask for full name, mobile number, travel or check-in date (and check-out for stays), number of adults and children; 3) read the details back and ask the guest to confirm; 4) only after they confirm, create the booking. Prices on the website are starting prices: staff confirm the final price by phone.' AS x, 2 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'Taking a booking in the chat');

INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'booking' AS c, 'Advance payment and transaction ID' AS t,
  'After the booking is created, share our payment numbers exactly as listed under PAYMENT ACCOUNTS. Ask the guest to send the advance with Send Money, then to tell you the payment method, the transaction ID (TrxID), the amount and the number they paid from. Our staff check every payment before confirming; never tell a guest the booking is confirmed.' AS x, 3 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'Advance payment and transaction ID');

INSERT INTO ai_knowledge (category, title, content, sort_order)
SELECT * FROM (SELECT 'rule' AS c, 'When to pass the chat to a person' AS t,
  'Pass the chat to our team when the guest asks for a person, wants a custom or group trip, wants to change or cancel a booking, has a complaint or a refund question, or asks something the website data does not answer.' AS x, 4 AS s) a
WHERE NOT EXISTS (SELECT 1 FROM ai_knowledge WHERE title = 'When to pass the chat to a person');
