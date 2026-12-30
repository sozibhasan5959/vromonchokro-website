-- Custom trips: inside Bangladesh or abroad, air ticket yes/no, and how many couples.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tour_requests' AND COLUMN_NAME = 'region');
SET @s := IF(@c = 0, 'ALTER TABLE tour_requests ADD COLUMN region VARCHAR(15) NULL AFTER source, ADD COLUMN air_ticket VARCHAR(10) NULL AFTER transport, ADD COLUMN couples SMALLINT UNSIGNED NULL AFTER group_type, ADD KEY idx_tour_requests_phone (phone)', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Menu: "Events" reads "Upcoming Events". Only where nobody has typed another label.
UPDATE menu_items SET label_en = 'Upcoming Events' WHERE location = 'header' AND parent_id IS NULL AND url = '/events' AND label_en = 'Events';
UPDATE menu_items SET label_bn = 'আসন্ন ইভেন্ট' WHERE location = 'header' AND parent_id IS NULL AND url = '/events' AND label_bn = 'ইভেন্ট';

-- Homepage: upcoming departures come before "A day on the river", so the river and our houseboats stand together.
SET @r := (SELECT sort_order FROM home_sections WHERE section_key = 'river');
SET @e := (SELECT sort_order FROM home_sections WHERE section_key = 'events');
UPDATE home_sections SET sort_order = IF(section_key = 'river', @e, @r) WHERE section_key IN ('river', 'events') AND @r < @e;

-- Homepage: visa heading without the office address.
UPDATE home_sections SET heading_en = 'Process your visa' WHERE section_key = 'visa' AND heading_en = 'Visa processing from Motijheel';
UPDATE home_sections SET heading_bn = 'আপনার ভিসা প্রসেস করুন' WHERE section_key = 'visa' AND heading_bn = 'ভিসা প্রসেসিং, মতিঝিল থেকে';

-- Homepage hero: the small "Welcome to ..." line is off. It can be switched on again in ERP > Hero section.
UPDATE settings SET setting_value = REPLACE(setting_value, '"show_badge":true', '"show_badge":false') WHERE setting_key = 'hero';

-- Visa: what the fee is made of, line by line.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visas' AND COLUMN_NAME = 'fee_items');
SET @s := IF(@c = 0, 'ALTER TABLE visas ADD COLUMN fee_items TEXT NULL', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Pages: the line under the page title can be switched off (it is still the text Google shows).
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'page_seo' AND COLUMN_NAME = 'show_intro');
SET @s := IF(@c = 0, 'ALTER TABLE page_seo ADD COLUMN show_intro TINYINT(1) NOT NULL DEFAULT 1', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
UPDATE page_seo SET show_intro = 0 WHERE page_key = 'contact';

-- Office hours: 10 in the morning to 6 in the evening.
UPDATE settings SET setting_value = JSON_SET(setting_value, '$.hours_bn', 'প্রতিদিন সকাল ১০:০০টা – সন্ধ্যা ৬:০০টা', '$.hours_en', 'Daily, 10:00 AM – 6:00 PM') WHERE setting_key = 'business' AND JSON_VALID(setting_value);
UPDATE faqs SET answer_en = REPLACE(answer_en, '10 AM to 12 AM', '10 AM to 6 PM') WHERE answer_en LIKE '%10 AM to 12 AM%';
UPDATE faqs SET answer_bn = REPLACE(answer_bn, 'রাত ১২টা', 'সন্ধ্যা ৬টা') WHERE answer_bn LIKE '%রাত ১২টা%';
