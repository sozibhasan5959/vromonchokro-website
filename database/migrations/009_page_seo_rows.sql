-- 009: SEO rows for pages added in rounds 3 and 4 (offers, gallery, memories), so their titles and
-- descriptions can be edited under SEO in the ERP. Pages already fall back to these texts in code.
-- Safe to re-run: existing rows are left as they are.
SET NAMES utf8mb4;
INSERT IGNORE INTO page_seo (`page_key`, `title_bn`, `title_en`, `description_bn`, `description_en`) VALUES ('offers', 'অফার ও ডিসকাউন্ট', 'Offers & deals', 'ভ্রমণচক্রের চলতি ট্যুর অফার, প্রোমো কোড ও সীমিত সময়ের ডিসকাউন্ট।', 'Current VromonChokro tour offers, promo codes and limited-time discounts.');
INSERT IGNORE INTO page_seo (`page_key`, `title_bn`, `title_en`, `description_bn`, `description_en`) VALUES ('gallery', 'ছবি ও ভিডিও গ্যালারি', 'Photo & video gallery', 'আমাদের ট্যুর, হাউজবোট আর অতিথিদের ভ্রমণের ছবি ও ভিডিও।', 'Photos and videos from our tours, houseboats and guests.');
INSERT IGNORE INTO page_seo (`page_key`, `title_bn`, `title_en`, `description_bn`, `description_en`) VALUES ('memories', 'অতিথিদের ভ্রমণ স্মৃতি', 'Guest travel memories', 'ভ্রমণচক্রের সাথে ঘুরে আসা অতিথিদের ছবি, ভিডিও আর অভিজ্ঞতা।', 'Photos, videos and stories from guests who travelled with VromonChokro.');
