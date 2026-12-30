import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import type { RowDataPacket } from 'mysql2';
import { expect, test } from './fixtures';
import { db, STATE } from './db';

/**
 * Mock OpenAI-compatible APIs: /limit answers 429 (limit used up), /down answers 500, /bad 401, /ok answers.
 * The /ok answer proves what the assistant was given (website data, staff notes, the key).
 */
const hits: Record<string, number> = {};
const auth: Record<string, string> = {};
function startMock(port: number) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const name = (req.url || '').split('/')[1];
      hits[name] = (hits[name] || 0) + 1;
      auth[name] = String(req.headers.authorization || '');
      if (name === 'limit') { res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '60' }); res.end(JSON.stringify({ error: { message: 'Rate limit reached for requests per day' } })); return; }
      if (name === 'down') { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"error":{"message":"upstream exploded"}}'); return; }
      if (name === 'bad') { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end('{"error":{"message":"Invalid API key"}}'); return; }
      const j = JSON.parse(body || '{}');
      const system = String(j.messages?.[0]?.content || '');
      const last = String(j.messages?.at(-1)?.content || '');
      let text = `Mock answer from ${j.model}.`;
      if (/OK/.test(last) && /connection test/.test(system)) text = `OK ${j.model}`;
      else if (/pickup/i.test(last)) text = system.includes('Kamalapur gate 3') ? 'Pickup is at **Kamalapur gate 3**.' : 'I do not know the pickup point.';
      else if (system.includes('/tours/sreemangal-tour')) text = `The Sreemangal tour:\n- starts from the price on the page\n- book here: /tours/sreemangal-tour`;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }] }));
    });
  });
  return new Promise<http.Server>((r) => server.listen(port, '127.0.0.1', () => r(server)));
}

test.describe.serial('AI assistant with automatic provider switching', () => {
  let server: http.Server;
  let admin: APIRequestContext;
  const M = 'http://127.0.0.1:3998';
  const erp = async (data: Record<string, unknown>) => {
    const res = await admin.post('/api/erp/assistant', { data });
    const body = await res.json();
    expect(res.ok(), JSON.stringify(body)).toBeTruthy();
    return body;
  };
  const provider = async (label: string) => {
    const conn = await db();
    const [[p]] = await conn.query<RowDataPacket[]>('SELECT *, cooldown_until > NOW() AS resting FROM ai_providers WHERE label = ?', [label]);
    await conn.end();
    return p;
  };

  test.beforeAll(async ({ baseURL }) => {
    server = await startMock(3998);
    const conn = await db();
    await conn.execute("DELETE FROM ai_providers WHERE label LIKE 'E2E %'");
    await conn.execute("DELETE FROM ai_knowledge WHERE title LIKE 'E2E %'");
    const cookie = JSON.parse(fs.readFileSync(STATE, 'utf8')).cookies.find((c: { name: string }) => c.name === 'vc_erp');
    const [[s]] = await conn.query<RowDataPacket[]>('SELECT csrf_token FROM sessions WHERE id = ?', [crypto.createHash('sha256').update(cookie.value).digest('hex')]);
    await conn.end();
    admin = await pwRequest.newContext({ baseURL, storageState: STATE, extraHTTPHeaders: { Origin: baseURL!, 'X-CSRF-Token': s.csrf_token } });
  });

  test.afterAll(async () => {
    const conn = await db();
    await conn.execute("DELETE FROM ai_providers WHERE label LIKE 'E2E %'");
    await conn.execute("DELETE FROM ai_knowledge WHERE title LIKE 'E2E %'");
    await conn.execute("DELETE FROM ai_chats WHERE page LIKE '/%' AND created_at > NOW() - INTERVAL 1 HOUR");
    await conn.execute("DELETE FROM settings WHERE setting_key = 'assistant'");
    await conn.end();
    await admin.dispose();
    server.close();
  });

  test('no button on the website until a provider is set up', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('ai-open')).toHaveCount(0);
  });

  test('admin adds providers in the ERP; keys are stored encrypted; Test shows the answer', async ({ browser }) => {
    await erp({ action: 'provider.save', label: 'E2E Limit', base_url: `${M}/limit`, model: 'mock-limit', api_key: 'sk-e2e-limit', priority: 10 });
    await erp({ action: 'provider.save', label: 'E2E Down', base_url: `${M}/down`, model: 'mock-down', api_key: 'sk-e2e-down', priority: 20 });
    // A known provider saved without an address gets it filled in.
    await erp({ action: 'provider.save', label: 'E2E Gemini named', base_url: '', model: 'gemini-2.5-flash', api_key: 'sk-e2e-gemini', priority: 90, is_enabled: false });
    expect((await provider('E2E Gemini named')).base_url).toBe('https://generativelanguage.googleapis.com/v1beta/openai');
    // Plain http is refused for anything but localhost.
    const bad = await admin.post('/api/erp/assistant', { data: { action: 'provider.save', label: 'E2E Evil', base_url: 'http://example.com/v1', model: 'x', api_key: 'sk-e2e-evil-key' } });
    expect(bad.status()).toBe(422);

    const ctx = await browser.newContext({ storageState: STATE });
    const page = await ctx.newPage();
    await page.goto('/erp/assistant');
    await page.getByTestId('ai-add-provider').click();
    const form = page.getByTestId('ai-provider-form');
    // Picking a known provider fills the address in; staff only paste the key.
    await form.getByTestId('ai-provider-pick').selectOption('Groq');
    await expect(form.getByLabel('Model')).toHaveValue('llama-3.3-70b-versatile');
    await expect(form.getByText('https://api.groq.com/openai/v1')).toBeVisible();
    await expect(form.getByLabel('API address (OpenAI-compatible)')).toHaveCount(0);
    await form.getByTestId('ai-provider-pick').selectOption('custom');
    await form.getByLabel('Name').fill('E2E Works');
    await form.getByLabel('Model').fill('mock-ok');
    await form.getByLabel('API address (OpenAI-compatible)').fill(`${M}/ok`);
    await form.getByLabel(/^API key/).fill('sk-e2e-works-123');
    await form.getByLabel(/^Order/).fill('30');
    await form.getByRole('button', { name: 'Save provider' }).click();
    const row = page.locator('tr').filter({ hasText: 'E2E Works' });
    await expect(row).toBeVisible();
    await expect(page.locator('body')).not.toContainText('sk-e2e-works-123');
    const p = await provider('E2E Works');
    expect(p.key_enc).toMatch(/^v1\./);
    expect(p.key_enc).not.toContain('sk-e2e');
    await row.getByRole('button', { name: 'Test' }).click();
    await expect(row.getByTestId('ai-test-result')).toHaveText('Works: OK mock-ok');
    expect(auth.ok).toBe('Bearer sk-e2e-works-123');
    // A test never rests a provider, even when it fails.
    await page.locator('tr').filter({ hasText: 'E2E Limit' }).getByRole('button', { name: 'Test' }).click();
    await expect(page.locator('tr').filter({ hasText: 'E2E Limit' }).getByTestId('ai-test-result')).toContainText('Failed: HTTP 429');
    expect((await provider('E2E Limit')).resting).toBeFalsy();
    await ctx.close();
  });

  test('guest asks on the website: limit-hit and broken providers are skipped and rested, the next one answers', async ({ page }) => {
    hits.limit = 0; hits.down = 0; hits.ok = 0;
    await page.goto('/');
    await page.getByTestId('support-open').click();
    await page.getByTestId('ai-open').click();
    const panel = page.getByTestId('ai-panel');
    await expect(panel).toContainText('Chokro AI');
    await panel.getByLabel('Type your question…').fill('How much is the sreemangal tour?');
    await panel.getByTestId('ai-send').click();
    const reply = panel.getByTestId('ai-reply').last();
    await expect(reply).toContainText('The Sreemangal tour');
    await expect(reply.getByRole('link', { name: '/tours/sreemangal-tour' })).toHaveAttribute('href', '/tours/sreemangal-tour');
    expect([hits.limit, hits.down, hits.ok]).toEqual([1, 1, 1]);
    const lim = await provider('E2E Limit');
    expect(lim.resting).toBe(1);
    expect(lim.last_error).toContain('HTTP 429');
    expect((await provider('E2E Down')).resting).toBe(1);
    expect((await provider('E2E Works')).ok_count).toBeGreaterThanOrEqual(2);

    // The next question goes straight to the working provider.
    await panel.getByLabel('Type your question…').fill('Thanks, and the tour again?');
    await panel.getByLabel('Type your question…').press('Enter');
    await expect(panel.getByTestId('ai-reply')).toHaveCount(2);
    expect([hits.limit, hits.down, hits.ok]).toEqual([1, 1, 2]);
    // The conversation survives moving to another page.
    await page.goto('/tours');
    await page.getByTestId('support-open').click();
    await page.getByTestId('ai-open').click();
    await expect(page.getByTestId('ai-panel').getByTestId('ai-reply')).toHaveCount(2);
  });

  test('staff train it with a note; the next answer uses it', async ({ browser, page }) => {
    const ctx = await browser.newContext({ storageState: STATE });
    const erpPage = await ctx.newPage();
    await erpPage.goto('/erp/assistant');
    await erpPage.getByTestId('ai-add-note').click();
    await erpPage.getByLabel('Title').fill('E2E Pickup point');
    await erpPage.getByLabel('What the assistant should know').fill('All Dhaka tours leave from Kamalapur gate 3 at 10 PM.');
    await erpPage.getByRole('button', { name: 'Save note' }).click();
    await expect(erpPage.getByTestId('ai-knowledge')).toContainText('E2E Pickup point');
    await expect(erpPage.getByTestId('ai-resting').first()).toContainText('Resting until');
    await expect(erpPage.getByRole('link', { name: 'Open AI chats' })).toBeVisible();

    await page.goto('/bn');
    await page.getByTestId('support-open').click();
    await page.getByTestId('ai-open').click();
    const panel = page.getByTestId('ai-panel');
    await panel.getByLabel('আপনার প্রশ্ন লিখুন…').fill('Where is the pickup?');
    await panel.getByTestId('ai-send').click();
    await expect(panel.getByTestId('ai-reply').last()).toHaveText('Pickup is at Kamalapur gate 3.');
    await ctx.close();
  });

  test('when every provider fails the guest is sent to the hotline; reset makes a provider ready again', async ({ page }) => {
    const works = await provider('E2E Works');
    await erp({ action: 'provider.toggle', id: works.id, is_enabled: false });
    await page.goto('/');
    await page.getByTestId('support-open').click();
    await page.getByTestId('ai-open').click();
    const panel = page.getByTestId('ai-panel');
    await panel.getByLabel('Type your question…').fill('Anyone there?');
    await panel.getByTestId('ai-send').click();
    await expect(panel.getByTestId('ai-reply').last()).toContainText('Sorry, I cannot answer right now');
    await expect(panel.getByTestId('ai-reply').last()).toContainText('01888001280');

    const lim = await provider('E2E Limit');
    await erp({ action: 'provider.reset', id: lim.id });
    expect((await provider('E2E Limit')).resting).toBeFalsy();
    // Off in the settings: the button disappears and the API refuses.
    await erp({ action: 'settings', enabled: false, name: 'Chokro AI' });
    await page.goto('/');
    await expect(page.getByTestId('ai-open')).toHaveCount(0);
    const res = await page.request.post('/api/public/assistant', { headers: { Origin: new URL(page.url()).origin }, data: { message: 'hi', locale: 'en' } });
    expect(res.status()).toBe(404);
  });
});
