-- English text for the travel tips post and the terms page (old site had them only in Bengali).
-- Safe to run more than once: it only fills English fields that are still empty.
SET NAMES utf8mb4;
UPDATE blog_posts SET content_en = '<h2>1. Plan and prepare before you travel</h2>
<ul>
<li><strong>Do your research:</strong> learn about your destination, the weather and the sights before you go.</li>
<li><strong>Book early:</strong> booking flights and hotels in advance saves money.</li>
<li><strong>Documents:</strong> keep digital and printed copies of your passport, ID card and tickets, stored separately.</li>
<li><strong>Budget and bank:</strong> list your expected costs, and for international trips let your bank know your travel plans.</li>
</ul>
<h2>2. Packing tips</h2>
<ul>
<li><strong>Pack light:</strong> take only what you need.</li>
<li><strong>Packing cubes:</strong> use them to keep clothes organised and save space.</li>
<li><strong>Roll, don\'t fold:</strong> rolled clothes take less space and crease less.</li>
<li><strong>Versatile clothing:</strong> pick clothes you can wear in more than one way.</li>
<li><strong>Emergency kit:</strong> carry a first aid kit, a power bank and a universal adapter.</li>
</ul>
<h2>3. Staying safe while you travel</h2>
<ul>
<li><strong>Emergency details:</strong> keep your hotel address and emergency numbers on your phone and on paper.</li>
<li><strong>Money and cards:</strong> don\'t keep all your money in one place.</li>
<li><strong>Avoid free Wi-Fi:</strong> be careful when using public Wi-Fi.</li>
<li><strong>Ask locals:</strong> local people are the best source of advice about a place.</li>
</ul>
<h2>4. Making the most of your trip</h2>
<ul>
<li><strong>Local food:</strong> enjoy the local food and culture.</li>
<li><strong>Stay flexible:</strong> if things don\'t go exactly to plan, don\'t worry, enjoy the moment.</li>
<li><strong>Start early:</strong> reach popular sights early in the morning to avoid the crowds.</li>
<li><strong>Photos and memories:</strong> check that your camera and phone chargers are packed and working.</li>
</ul>' WHERE slug = 'essential-travel-tips' AND (content_en IS NULL OR content_en = '');
UPDATE blog_posts SET excerpt_en = '1. Plan before you travel. Research your destination, weather and sights in advance. Book flights and hotels early to save money. Keep digital and printed copies of your documents.' WHERE slug = 'essential-travel-tips' AND (excerpt_en IS NULL OR excerpt_en = '');
UPDATE pages SET content_en = '<p><strong>VromonChokro</strong></p>
<p>Welcome to the VromonChokro website. By using our website you agree to the following terms and conditions. Please read them carefully before using any of our travel services.</p>
<hr>
<h2>1. General terms</h2>
<p>1.1 As a travel agency, VromonChokro provides domestic and international tour packages, hotel bookings, transport, visa assistance and related services.<br>1.2 Information, package prices and services on this website may change at any time without prior notice.<br>1.3 All content on this website (text, images, logo) is the property of VromonChokro and may not be used without permission.</p>
<hr>
<h2>2. Booking and payment</h2>
<p>2.1 An advance booking payment is required to confirm any tour or service.<br>2.2 A booking may be cancelled if full payment is not made within the agreed time.<br>2.3 Payment is accepted by bKash, Nagad, bank transfer or online payment (where applicable).<br>2.4 Prices of international tours may be adjusted if the dollar exchange rate changes.</p>
<hr>
<h2>3. Cancellation and refunds</h2>
<p>3.1 If the client cancels, the following charges may apply:</p>
<ul>
<li>Cancelled more than 15 days before the tour: a partial charge applies</li>
<li>Cancelled within 7 days: a set percentage is deducted</li>
<li>Cancelled within 48 hours: a refund may not be possible</li>
</ul>
<p>3.2 Hotels, airlines and other third-party providers apply their own refund policies.<br>3.3 In case of natural disasters, political unrest or other unavoidable circumstances, the refund policy may change.</p>
<hr>
<h2>4. Visas and documents</h2>
<p>4.1 Visa approval depends entirely on the embassy or consulate concerned.<br>4.2 VromonChokro is not responsible if a visa is rejected.<br>4.3 The applicant is fully responsible for any wrong or incomplete information they provide.</p>
<hr>
<h2>5. Travel risk and limitation of liability</h2>
<p>5.1 VromonChokro is not responsible for accidents, illness, lost belongings or delays during travel.<br>5.2 If the schedule changes because of natural disasters, weather, flight cancellations, political situations or similar causes, travellers must accept the change.<br>5.3 Travel insurance is the traveller\'s own responsibility.</p>
<hr>
<h2>6. Code of conduct</h2>
<p>6.1 All travellers must follow local laws and rules during the tour.<br>6.2 A traveller may be removed from the tour, at their own responsibility, for misconduct, disorderly behaviour or illegal activity.</p>
<hr>
<h2>7. Price changes</h2>
<p>7.1 Package prices may change because of changes in transport fares, hotel charges or government taxes.<br>7.2 A quoted price is not fixed until the final confirmation.</p>
<hr>
<h2>8. Privacy</h2>
<p>8.1 Clients\' personal information is kept confidential and used only for booking purposes.<br>8.2 Information is not shared with any third party, except where the law requires it.</p>
<hr>
<h2>9. Changes to these terms</h2>
<p>VromonChokro reserves the right to change or update these terms at any time. Changes take effect as soon as they are published on this website.</p>
<hr>
<h2>Contact</h2>
<p>For any question or complaint, contact us:<br>Phone: 01888001280<br>Email: info@vromonchokro.com<br>Website: vromonchokro.com</p>' WHERE slug = 'terms' AND (content_en IS NULL OR content_en = '');
