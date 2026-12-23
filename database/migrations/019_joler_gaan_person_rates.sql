-- 019: Joler Gaan houseboat, "Padma fog festival" poster: price per person by how many share a room
-- (8 people 2,300 each ... 2 people 3,800 each), children 0-3 free, 4-7 at 1,000, older pay as adults.
-- Each group gets one room (sleeps 8). Only rooms still priced per room are changed, so edits made in the ERP are kept.
-- The old per-night price is cleared: staff bookings then default to a full room (8 × 2,300).
SET NAMES utf8mb4;
UPDATE property_rooms r JOIN properties p ON p.id = r.property_id
   SET r.pricing_mode = 'person',
       r.person_rates = '[{"g":2,"p":3800},{"g":3,"p":3150},{"g":4,"p":2800},{"g":5,"p":2600},{"g":6,"p":2500},{"g":7,"p":2400},{"g":8,"p":2300}]',
       r.child_free_age = 3, r.child_reduced_age = 7, r.child_price = 1000,
       r.max_guests = COALESCE(r.max_guests, 8),
       r.price_per_night = NULL
 WHERE p.slug = 'joler-gaan-rhythmic-houseboat' AND r.pricing_mode = 'room';
