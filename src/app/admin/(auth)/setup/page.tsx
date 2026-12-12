import Link from 'next/link';
import { SetupForm } from '@/components/admin/AuthForms';
import { setupState } from '@/lib/server/setup';

export const metadata = { title: 'First-time setup' };

export default async function SetupPage() {
  const state = await setupState();
  return (
    <>
      <h1 className="text-2xl font-bold text-forest-950">First-time setup</h1>
      {state === 'open' ? (
        <>
          <p className="mb-6 mt-1 text-sm text-ink-500">Create the owner (super admin) account. This page closes as soon as one account exists.</p>
          <SetupForm />
        </>
      ) : state === 'no-token' ? (
        <p className="mt-4 text-sm leading-relaxed text-ink-700">
          Setup is locked. Add an <code className="rounded bg-sand-200 px-1">ADMIN_SETUP_TOKEN</code> environment variable (at least 12 random characters) on the server, restart the app and reload this page.
          Alternatively run <code className="rounded bg-sand-200 px-1">npm run admin:create</code> on the server.
        </p>
      ) : (
        <p className="mt-4 text-sm text-ink-700">Setup is already complete. <Link href="/admin/login" className="font-semibold text-forest-800 underline">Sign in</Link>. You can remove ADMIN_SETUP_TOKEN from the server now.</p>
      )}
    </>
  );
}
