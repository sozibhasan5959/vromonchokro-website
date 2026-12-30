/** Number for wa.me links: digits only, with the Bangladesh code when someone typed 01XXXXXXXXX. */
export function waNumber(phone: string) {
  const d = phone.replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(d) ? `88${d}` : d;
}
