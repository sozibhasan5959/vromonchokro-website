-- 021: Joler Gaan houseboat page content from the client's poster: one deck with its 8 cabins, onboard cards
-- (group room, how the price works, children), amenities and tags. Only empty fields are filled, so edits made in the ERP are kept.
SET NAMES utf8mb4;
UPDATE properties SET
  decks = IF(decks IS NULL OR decks IN ('', '[]'), '[{"name_bn":"মেইন ডেক","name_en":"Main deck","note_bn":"অ্যাটাচড বাথ ও প্রাইভেট ব্যালকনি","note_en":"Attached bath & private balcony","front_bn":"","front_en":"","back_bn":"","back_en":""}]', decks),
  onboard = IF(onboard IS NULL OR onboard IN ('', '[]'), '[{"title_bn":"প্রতিটি গ্রুপের জন্য","title_en":"For every group","body_bn":"প্রতিটি গ্রুপ পাবে নিজেদের একটি রুম, সাথে অ্যাটাচড বাথ আর প্রাইভেট ব্যালকনি। একটি রুমে সর্বোচ্চ ৮ জন।","body_en":"Each group gets its own room with an attached bath and a private balcony. Up to 8 people per room."},{"title_bn":"দাম যেভাবে","title_en":"How the price works","body_bn":"দাম জনপ্রতি, রুমে কতজন থাকছেন তার ওপর। ৮ জন একসাথে হলে জনপ্রতি ২,৩০০ টাকা, ২ জন হলে জনপ্রতি ৩,৮০০ টাকা। পুরো তালিকা উপরে কেবিনের দামে।","body_en":"Prices are per person and depend on how many share the room: 2,300 each for 8 people, 3,800 each for 2. The full list is with the cabins above."},{"title_bn":"শিশুদের জন্য","title_en":"Children","body_bn":"০-৩ বছর ফ্রি, ৪-৭ বছর ১,০০০ টাকা, ৭ বছরের বেশি হলে বড়দের ভাড়া।","body_en":"Free up to 3 years, 1,000 for 4 to 7 years, older children pay the adult price."}]', onboard),
  amenities_bn = IF(amenities_bn IS NULL OR amenities_bn = '', CONCAT('অ্যাটাচড বাথরুম', CHAR(10), 'প্রাইভেট ব্যালকনি'), amenities_bn),
  amenities_en = IF(amenities_en IS NULL OR amenities_en = '', CONCAT('Attached bathroom', CHAR(10), 'Private balcony'), amenities_en),
  tags_bn = IF(tags_bn IS NULL OR tags_bn = '', CONCAT('গ্রুপ ট্রিপ', CHAR(10), 'ফ্যামিলি ট্রিপ'), tags_bn),
  tags_en = IF(tags_en IS NULL OR tags_en = '', CONCAT('Group trip', CHAR(10), 'Family trip'), tags_en)
WHERE slug = 'joler-gaan-rhythmic-houseboat';

UPDATE property_rooms r JOIN properties p ON p.id = r.property_id SET
  r.note_bn = IF(r.note_bn IS NULL OR r.note_bn = '', 'অ্যাটাচড বাথ ও প্রাইভেট ব্যালকনি', r.note_bn),
  r.note_en = IF(r.note_en IS NULL OR r.note_en = '', 'Attached bath and private balcony', r.note_en),
  r.amenities_bn = IF(r.amenities_bn IS NULL OR r.amenities_bn = '', CONCAT('অ্যাটাচড বাথরুম', CHAR(10), 'প্রাইভেট ব্যালকনি'), r.amenities_bn),
  r.amenities_en = IF(r.amenities_en IS NULL OR r.amenities_en = '', CONCAT('Attached bathroom', CHAR(10), 'Private balcony'), r.amenities_en),
  r.deck = IF(r.deck IS NULL OR r.deck = '', 'Main deck', r.deck)
WHERE p.slug = 'joler-gaan-rhythmic-houseboat';
