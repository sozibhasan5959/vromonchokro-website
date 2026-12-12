import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/admin/AuthForms';
import { getSessionUser, pinSignInEnabled } from '@/lib/server/auth';
import { setupState } from '@/lib/server/setup';

export const metadata = { title: 'ERP Login' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; method?: string }> }) {
  if (await getSessionUser()) redirect('/erp');
  const state = await setupState();
  const { next, method } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-bold text-forest-950">ERP Login</h1>
      <p className="mb-6 mt-1 text-sm text-ink-500">Staff only</p>
      {state === 'open' ? (
        <p className="mb-6 rounded-md bg-river-50 px-3 py-2 text-sm text-river-800">No ERP account exists yet. <Link className="font-semibold underline" href="/erp/setup">Run first-time setup</Link>.</p>
      ) : null}
      <LoginForm next={next} pinFirst={method !== 'email' && (await pinSignInEnabled())} />
    </>
  );
}
