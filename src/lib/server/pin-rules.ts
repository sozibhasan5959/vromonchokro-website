/** Rules every ERP sign-in PIN must meet (shared by the ERP forms and the ERP_OWNER_PIN recovery at start-up). */
export function pinProblems(pin: string): string | null {
  if (pin.length < 8 || pin.length > 64) return 'PIN must be 8 to 64 characters.';
  if (/^(.)\1+$/.test(pin)) return 'PIN cannot be one repeated character.';
  if (/^\d+$/.test(pin) && '0123456789012345678909876543210987654321'.includes(pin)) return 'PIN cannot be a simple sequence.';
  return null;
}
