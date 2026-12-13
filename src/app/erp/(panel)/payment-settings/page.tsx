import { can, requireUser } from '@/lib/server/auth';
import { METHOD_FIELDS, allMethods, gatewayConfig } from '@/lib/server/payments';
import { encryptionReady } from '@/lib/server/secret-box';
import { publicOrigin } from '@/lib/server/request';
import { PaymentMethodForm } from '@/components/admin/PaymentSettings';
import { Card, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Payment methods' };

const GUIDE: Record<string, { title: string; steps: React.ReactNode[] }> = {
  bkash: { title: 'bKash (manual)', steps: [
    'Type your bKash number and account type, tick "Show this method", Save.',
    'Customers see the number on their booking page, send the money, and enter the transaction ID (TrxID).',
    'Accounts open ERP > Payments, check the TrxID in the bKash app or merchant statement, then click Verify and choose who confirmed it.',
    'গ্রাহক টাকা পাঠিয়ে TrxID দেবে। bKash অ্যাপে মিলিয়ে তারপর Verify চাপবেন।',
  ] },
  nagad: { title: 'Nagad (manual)', steps: ['Same as bKash: number + type, then verify each TrxID from the Nagad app before clicking Verify.'] },
  rocket: { title: 'Rocket (manual)', steps: ['Same as bKash. Use the full Rocket number including the last check digit.'] },
  bank: { title: 'Bank transfer', steps: ['Fill in bank name, account name, number, branch and routing number. Customers write the invoice number as the reference. Verify after you see the deposit in your bank statement.'] },
  cash: { title: 'Cash at office', steps: ['Shown to customers as an option. When a guest pays cash, open the booking and use "Record a payment" with method Cash.'] },
  eps: { title: 'EPS online gateway (cards, bKash, Nagad, internet banking)', steps: [
    <>Apply for a merchant account with EPS (Easy Payment System, eps.com.bd). They usually ask for a trade licence, TIN/BIN, NID, bank account details and a live website that shows Terms, Privacy and Refund policy pages.</>,
    <>EPS sends <b>sandbox (test)</b> credentials: Merchant ID, Store ID, Username, Password and Hash Key. Paste them below with Mode = sandbox, tick &quot;Show this method&quot; and Save.</>,
    <>Make a test booking on the website, confirm it here in the ERP, open the customer link and pay with the EPS test card or wallet. The payment must show as <b>verified</b> in ERP &gt; Payments. If it does not, see the note under the gateway.</>,
    <>Ask EPS for <b>live</b> credentials, paste them, change Mode to live, Save, and do one small real payment.</>,
    'EPS এ মার্চেন্ট অ্যাকাউন্ট খুলে টেস্ট ক্রেডেনশিয়াল নিন, এখানে sandbox মোডে বসিয়ে একটি টেস্ট পেমেন্ট করুন, সফল হলে লাইভ ক্রেডেনশিয়াল বসান।',
  ] },
  sslcommerz: { title: 'SSLCommerz online gateway', steps: [
    <>For testing, create a free sandbox store at developer.sslcommerz.com. You get a Store ID and Store Password by email.</>,
    <>Paste them below with Mode = sandbox, tick &quot;Show this method&quot;, Save, and make a test payment from a confirmed booking.</>,
    <>For real payments, apply for a merchant account at sslcommerz.com. After approval, replace with the live Store ID and password and set Mode = live.</>,
  ] },
};

export default async function PaymentSettingsPage() {
  await requireUser(can.managePaymentSettings);
  const [rows, origin] = await Promise.all([allMethods(), publicOrigin()]);
  const enc = encryptionReady();
  return (
    <>
      <PageTitle title="Payment methods" sub="Choose how customers can pay. Manual methods need staff verification; online gateways are verified automatically with the gateway." />
      <Card title="Before you start" className="mb-6">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-700">
          <li>
            <b>Encryption key (one time, needed only for online gateways).</b>{' '}
            {enc ? <span className="font-semibold text-forest-800">Done: the key is set on the server.</span> : <span className="font-semibold text-ember-700">Not set yet.</span>}{' '}
            In Hostinger: Websites &gt; your Node.js site &gt; Environment variables, add <code className="rounded bg-sand-100 px-1">PAYMENT_ENCRYPTION_KEY</code> with a random value of at least 32 characters, then Redeploy. Keep a private copy: if the key is lost or changed, re-enter the gateway credentials.
          </li>
          <li><b>Customers can pay online only after you confirm the booking</b> (and the price), so nobody pays for an unchecked estimate. Change this in Settings &gt; Booking &amp; payments.</li>
          <li>A payment counts as paid only when it is <b>verified</b>: by the gateway&apos;s own API for online payments, or by accounts staff for bKash/Nagad/bank/cash. A customer being sent back to the site proves nothing on its own.</li>
          <li>If a gateway asks for an IPN / notification URL, give it: <code className="break-all rounded bg-sand-100 px-1">{origin}/api/public/pay/ipn</code>. Success, fail and cancel addresses are sent automatically with every payment.</li>
        </ol>
      </Card>
      <div className="space-y-6">
        {rows.map((r) => {
          const spec = METHOD_FIELDS[r.code];
          if (!spec) return null;
          let config: Record<string, string> = {};
          try { config = JSON.parse(r.config_json || '{}'); } catch { /* keep empty */ }
          const g = GUIDE[r.code];
          const ready = r.kind === 'online' ? !!gatewayConfig(r) : true;
          return (
            <section key={r.code} id={r.code} className="grid gap-6 rounded-xl border border-ink-100 bg-white p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <div>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-forest-950">{g?.title || r.code}</h2>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.is_enabled ? 'bg-forest-100 text-forest-800' : 'bg-ink-100 text-ink-500'}`}>{r.is_enabled ? 'On' : 'Off'}</span>
                  {r.kind === 'online' ? <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ready ? 'bg-forest-100 text-forest-800' : 'bg-amber-100 text-amber-800'}`}>{ready ? `Ready (${config.mode || 'sandbox'})` : 'Needs credentials'}</span> : null}
                </div>
                <PaymentMethodForm code={r.code} kind={r.kind} enabled={!!r.is_enabled} ready={ready} hasSecrets={!!r.secret_enc} encryptionReady={enc}
                  config={config} fields={spec.config} secretFields={spec.secrets}
                  text={{ title_bn: r.title_bn || '', title_en: r.title_en || '', instructions_bn: r.instructions_bn || '', instructions_en: r.instructions_en || '', sort_order: r.sort_order }} />
              </div>
              <aside className="rounded-lg bg-sand-100/70 p-4 text-sm">
                <p className="mb-2 font-semibold text-forest-950">How to set it up</p>
                <ol className="list-decimal space-y-2 pl-5 text-ink-700">{g?.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                {r.code === 'eps' ? <p className="mt-3 text-xs text-ink-500">The EPS connection follows EPS&apos;s published merchant API (token, initialise, transaction status) and has not yet been tested against a live EPS sandbox. Test it with sandbox credentials first. If EPS gives you a different API address, enter it in &quot;API base URL&quot;.</p> : null}
              </aside>
            </section>
          );
        })}
      </div>
    </>
  );
}
