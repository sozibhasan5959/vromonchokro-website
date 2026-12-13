-- 007: Header menu in the BookingPaper order, an optional badge on menu items (e.g. DEALS on Offers)
-- and a /gallery link. Safe to re-run: the header is rebuilt only once (when it has no /gallery link yet).
-- After this, edit the menu freely under ERP > Site > Menus.
SET NAMES utf8mb4;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_items' AND COLUMN_NAME = 'badge_bn');
SET @s := IF(@c = 0, 'ALTER TABLE menu_items ADD COLUMN badge_bn VARCHAR(20) NULL AFTER label_en, ADD COLUMN badge_en VARCHAR(20) NULL AFTER badge_bn', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @do := (SELECT COUNT(*) = 0 FROM menu_items WHERE location = 'header' AND url = '/gallery');
DELETE FROM menu_items WHERE location = 'header' AND parent_id IS NOT NULL AND @do;
DELETE FROM menu_items WHERE location = 'header' AND @do;

INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'হোম', 'Home', '/', 0 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'গন্তব্য', 'Destinations', '/destinations', 1 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'প্যাকেজ', 'Packages', '/tours', 2 FROM DUAL WHERE @do;
SET @p := IF(@do, LAST_INSERT_ID(), NULL);
INSERT INTO menu_items (location, parent_id, label_bn, label_en, url, sort_order) SELECT 'header', @p, 'সব প্যাকেজ', 'All packages', '/tours', 0 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, parent_id, label_bn, label_en, url, sort_order) SELECT 'header', @p, 'দেশীয় ট্যুর', 'Domestic tours', '/domestic-tours', 1 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, parent_id, label_bn, label_en, url, sort_order) SELECT 'header', @p, 'আন্তর্জাতিক ট্যুর', 'International tours', '/international-tours', 2 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, parent_id, label_bn, label_en, url, sort_order) SELECT 'header', @p, 'অফবিট ট্যুর', 'Off-beat tours', '/offbeat-tours', 3 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, parent_id, label_bn, label_en, url, sort_order) SELECT 'header', @p, 'গ্রুপ ইভেন্ট', 'Group events', '/events', 4 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'শিপ', 'Ships', '/houseboats', 3 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'রিসোর্ট', 'Resorts', '/resorts', 4 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'ভিসা', 'Visa', '/visa', 5 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, badge_bn, badge_en, url, sort_order) SELECT 'header', 'অফার', 'Offers', 'ডিলস', 'DEALS', '/offers', 6 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'গ্যালারি', 'Gallery', '/gallery', 7 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'আমাদের সম্পর্কে', 'About', '/about', 8 FROM DUAL WHERE @do;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order) SELECT 'header', 'যোগাযোগ', 'Contact', '/contact', 9 FROM DUAL WHERE @do;

-- Footer: the offers link gets the same badge; gallery is added under Explore.
UPDATE menu_items SET badge_bn = 'ডিলস', badge_en = 'DEALS' WHERE location = 'footer_explore' AND url = '/offers' AND badge_en IS NULL;
INSERT INTO menu_items (location, label_bn, label_en, url, sort_order)
SELECT 'footer_explore', 'ছবি ও ভিডিও গ্যালারি', 'Photo & video gallery', '/gallery', 8 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE location = 'footer_explore' AND url = '/gallery');
