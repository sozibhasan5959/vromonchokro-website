import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';

/**
 * Stand-ins for the Telegram Bot API and a browser push service, for E2E tests only.
 * The app talks to the Telegram mock when TELEGRAM_API_BASE points here (local .env).
 * The push mock is HTTPS with a throwaway certificate that only the local test server trusts
 * (started with NODE_EXTRA_CA_CERTS=tests/e2e/.auth/push-cert.pem); it decrypts what it gets like a browser would.
 */
export const TG_TOKEN = '123456789:AAHe2eTestTokenAbcdefghijklmnopqrstu';
export const tg = {
  /** Telegram is unreachable: every message gets a server error. */
  down: false,
  /** Telegram refuses the formatting of a message. */
  refuseHtml: false,
  sent: [] as { chat_id: string; text: string; reply_markup?: unknown }[],
  updates: [{ update_id: 1, message: { chat: { id: 555000111, type: 'private', first_name: 'E2E', last_name: 'Owner' } } },
    { update_id: 2, message: { chat: { id: -1001234567890, type: 'supergroup', title: 'E2E Team Group' } } }],
};

export function startTelegram(port: number): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const m = (req.url || '').match(/^\/bot([^/]+)\/(\w+)/);
      const send = (code: number, data: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (!m || m[1] !== TG_TOKEN) return send(401, { ok: false, error_code: 401, description: 'Unauthorized' });
      const data = body ? JSON.parse(body) : {};
      if (m[2] === 'getMe') return send(200, { ok: true, result: { id: 123456789, is_bot: true, first_name: 'E2E Bot', username: 'vc_e2e_bot' } });
      if (m[2] === 'getUpdates') return send(200, { ok: true, result: tg.updates });
      if (m[2] === 'sendMessage') {
        if (tg.down) return send(502, { ok: false, error_code: 502, description: 'Bad Gateway' });
        if (tg.refuseHtml && data.parse_mode) return send(400, { ok: false, error_code: 400, description: "Bad Request: can't parse entities" });
        if (String(data.chat_id) === '999') return send(400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' });
        tg.sent.push({ chat_id: String(data.chat_id), text: data.text, reply_markup: data.reply_markup });
        return send(200, { ok: true, result: { message_id: tg.sent.length } });
      }
      send(404, { ok: false, description: 'Not Found' });
    });
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)));
}

/* ---------- push service ---------- */
export const CERT = 'tests/e2e/.auth/push-cert.pem';
export const KEY = 'tests/e2e/.auth/push-key.pem';
type Got = { path: string; headers: http.IncomingHttpHeaders; payload: Record<string, string> | null };
export const pushGot: Got[] = [];
const devices = new Map<string, { ecdh: crypto.ECDH; auth: Buffer; status: number }>();

const b64u = (b: Buffer) => b.toString('base64url');
const hmac = (key: Buffer, data: Buffer) => crypto.createHmac('sha256', key).update(data).digest();

/** A browser's side of a subscription: the keys the app encrypts to. status: what the push service answers. */
export function makeDevice(port: number, id: string, status = 201) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  devices.set(id, { ecdh, auth, status });
  return { endpoint: `https://127.0.0.1:${port}/push/${id}`, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } };
}

/** RFC 8291 / 8188 (aes128gcm) decryption, as the browser does it. */
function decrypt(id: string, body: Buffer): Record<string, string> | null {
  const d = devices.get(id);
  if (!d) return null;
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPub = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const uaPub = d.ecdh.getPublicKey();
  const secret = d.ecdh.computeSecret(asPub);
  const prkKey = hmac(d.auth, secret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const dec = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  dec.setAuthTag(ct.subarray(ct.length - 16));
  let plain = Buffer.concat([dec.update(ct.subarray(0, ct.length - 16)), dec.final()]);
  let end = plain.length - 1;
  while (end > 0 && plain[end] === 0) end--;
  plain = plain.subarray(0, end); // drop the 0x02 delimiter and padding
  return JSON.parse(plain.toString('utf8'));
}

export function startPush(port: number): Promise<https.Server> {
  const server = https.createServer({ cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const id = (req.url || '').split('/').pop() || '';
      let payload: Record<string, string> | null = null;
      try { payload = decrypt(id, Buffer.concat(chunks)); } catch { payload = null; }
      pushGot.push({ path: req.url || '', headers: req.headers, payload });
      res.writeHead(devices.get(id)?.status ?? 404);
      res.end();
    });
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)));
}
