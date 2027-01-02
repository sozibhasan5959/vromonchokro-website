import { z } from 'zod';
import { GROUPS, MEALS, STAY, TRANSPORT, WISHES } from './dream';

// Bangladeshi mobile (01XXXXXXXXX, optional +88) or an international number with 8-15 digits.
const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ''))
  .refine((v) => /^(\+?88)?01[3-9]\d{8}$/.test(v) || /^\+\d{8,15}$/.test(v), { message: 'invalidPhone' });

const optionalEmail = z
  .string()
  .trim()
  .max(190)
  .optional()
  .transform((v) => (v ? v.toLowerCase() : undefined))
  .refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), { message: 'invalidEmail' });

const antiSpam = {
  website: z.string().max(0).optional().or(z.literal('')), // honeypot: must stay empty
  t: z.coerce.number().optional(), // form render timestamp
};

export const enquirySchema = z.object({
  kind: z.enum(['booking', 'custom', 'visa', 'property', 'general', 'question']).default('booking'),
  item_type: z.enum(['tour', 'event', 'visa', 'resort', 'houseboat', 'destination']).optional(),
  item_slug: z.string().trim().max(160).optional(),
  name: z.string().trim().min(2, 'required').max(120),
  phone,
  email: optionalEmail,
  destination: z.string().trim().max(160).optional(),
  travel_date: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'required' }),
  adults: z.coerce.number().int().min(1).max(500).default(1),
  children: z.coerce.number().int().min(0).max(500).default(0),
  infants: z.coerce.number().int().min(0).max(500).default(0),
  message: z.string().trim().max(3000).optional(),
  locale: z.enum(['bn', 'en']).default('bn'),
  ...antiSpam,
}).superRefine((d, ctx) => {
  if (d.infants > d.adults) ctx.addIssue({ code: 'custom', path: ['infants'], message: 'infantsMax' });
  // A question from a package page must say what the guest wants to know.
  if (d.kind === 'question' && (d.message || '').length < 5) ctx.addIssue({ code: 'custom', path: ['message'], message: 'required' });
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'required').max(120),
  email: optionalEmail,
  phone: z.string().trim().max(30).optional(),
  subject: z.string().trim().max(255).optional(),
  message: z.string().trim().min(5, 'required').max(5000),
  ...antiSpam,
});

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().max(190).refine((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), { message: 'invalidEmail' }),
  source: z.string().max(50).optional(),
  ...antiSpam,
});

export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Bot heuristics: filled honeypot, or submitted faster than a human could. */
export function looksLikeBot(data: { website?: string; t?: number }): boolean {
  if (data.website) return true;
  if (data.t && Date.now() - data.t < 2500) return true;
  return false;
}

const isoDate = z.string().trim().optional().refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'required' });

export const bookingSchema = z.object({
  item: z.string().trim().max(200).optional(),
  destination: z.string().trim().max(160).optional(),
  name: z.string().trim().min(2, 'required').max(120),
  phone,
  email: optionalEmail,
  check_in: isoDate,
  check_out: isoDate,
  adults: z.coerce.number().int().min(1).max(500).default(1),
  children: z.coerce.number().int().min(0).max(500).default(0),
  rooms: z.union([z.literal(''), z.coerce.number().int().min(1).max(200)]).optional(),
  preferred_payment: z.string().trim().max(30).optional(),
  message: z.string().trim().max(3000).optional(),
  locale: z.enum(['bn', 'en']).default('en'),
  promo_code: z.string().trim().max(40).optional(),
  ...antiSpam,
}).superRefine((d, ctx) => {
  if (!d.item && !d.destination) ctx.addIssue({ code: 'custom', path: ['item'], message: 'required' });
  if (d.check_in && d.check_out && d.check_out < d.check_in) ctx.addIssue({ code: 'custom', path: ['check_out'], message: 'checkOutBeforeIn' });
});

/** bKash / Nagad / Rocket: the mobile number the money came from (Rocket adds one digit). Bank: account number or name. */
export function senderOk(method: string, sender: string): boolean {
  const v = sender.replace(/[\s\-()]/g, '');
  return ['bkash', 'nagad', 'rocket'].includes(method) ? /^(\+?88)?01[3-9]\d{8,9}$/.test(v) : sender.trim().length >= 4;
}

export const customerPaymentSchema = z.object({
  method: z.string().trim().max(30),
  amount: z.coerce.number().positive('required').max(10_000_000),
  /** The transaction ID, the number (or account) it was sent from and a screenshot are all needed. */
  trx_id: z.string({ error: 'trxNeeded' }).trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./_-]{5,59}$/, 'trxNeeded'),
  sender: z.string({ error: 'senderNeeded' }).trim().max(60),
  ...antiSpam,
}).superRefine((d, ctx) => {
  if (!senderOk(d.method, d.sender)) ctx.addIssue({ code: 'custom', path: ['sender'], message: 'senderNeeded' });
});

/** Instant room booking from a resort / houseboat page. Price and room are checked on the server. */
export const stayBookingSchema = z.object({
  /** Several rooms: [{ room_id, qty }]. A single room_id (older pages) is still accepted. */
  rooms: z.array(z.object({ room_id: z.coerce.number().int().positive(), qty: z.coerce.number().int().min(1).max(200).default(1) })).min(1).max(30).optional(),
  room_id: z.coerce.number().int().positive().optional(),
  check_in: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'required'),
  check_out: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'required'),
  adults: z.coerce.number().int().min(1).max(50).default(1),
  children: z.coerce.number().int().min(0).max(50).default(0),
  /** Children young enough to stay free (rooms priced per person). */
  infants: z.coerce.number().int().min(0).max(20).default(0),
  /** Seats in a shared room instead of whole rooms. */
  share: z.object({ room_id: z.coerce.number().int().positive(), kind: z.enum(['male', 'female', 'mixed']) }).optional().nullable(),
  name: z.string().trim().min(2, 'required').max(120),
  phone,
  email: optionalEmail,
  message: z.string().trim().max(1000).optional(),
  locale: z.enum(['bn', 'en']).default('en'),
  ...antiSpam,
}).refine((d) => d.rooms?.length || d.room_id || d.share, { message: 'required', path: ['rooms'] });

const oneOf = (keys: string[]) => z.string().trim().optional().transform((v) => (v && keys.includes(v) ? v : undefined));
const manyOf = (keys: string[]) => z.array(z.string()).max(30).optional().transform((v) => (v || []).filter((k) => keys.includes(k)));
/** The custom trip a guest puts together (website), or staff type in from WhatsApp or a call. */
export const dreamSchema = z.object({
  stops: z.array(z.object({ place: z.string().trim().min(2).max(120), nights: z.coerce.number().int().min(0).max(60).default(1) })).min(1, 'required').max(12),
  region: oneOf(['domestic', 'international']),
  boarding: z.string().trim().max(160).optional(),
  start_date: isoDate,
  flexible: z.coerce.boolean().default(false),
  group_type: oneOf(Object.keys(GROUPS)),
  couples: z.union([z.literal(''), z.null(), z.coerce.number().int().min(1).max(200)]).optional(),
  adults: z.coerce.number().int().min(1).max(500).default(2),
  children: z.coerce.number().int().min(0).max(500).default(0),
  air_ticket: oneOf(['with', 'without']),
  transport: manyOf(Object.keys(TRANSPORT)),
  stay_class: oneOf(Object.keys(STAY)),
  rooms: z.union([z.literal(''), z.null(), z.coerce.number().int().min(1).max(200)]).optional(),
  stay_wish: z.string().trim().max(255).optional(),
  meals: oneOf(Object.keys(MEALS)),
  wishes: manyOf(Object.keys(WISHES)),
  budget: z.union([z.literal(''), z.null(), z.coerce.number().min(0).max(100_000_000)]).optional(),
  budget_per: z.enum(['person', 'total']).default('person'),
  message: z.string().trim().max(3000).optional(),
  name: z.string().trim().min(2, 'required').max(120),
  phone,
  email: optionalEmail,
  locale: z.enum(['bn', 'en']).default('bn'),
  ...antiSpam,
});
export type DreamInput = z.infer<typeof dreamSchema>;
/** Staff type what they know: a phone number in any format, and the trip can stay empty for now. */
export const dreamStaffSchema = dreamSchema.extend({
  stops: z.array(z.object({ place: z.string().trim().min(2).max(120), nights: z.coerce.number().int().min(0).max(60).default(1) })).max(12).default([]),
  phone: z.string().trim().max(30).default(''),
  source: z.enum(['website', 'whatsapp', 'phone', 'facebook', 'office']).default('whatsapp'),
});
