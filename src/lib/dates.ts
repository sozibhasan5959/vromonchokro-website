/** Today's date in Bangladesh (UTC+6, no DST) as YYYY-MM-DD. Offers and bookings use local days. */
export const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
