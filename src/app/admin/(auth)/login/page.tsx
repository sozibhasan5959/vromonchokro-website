import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/admin/AuthForms';
import { getSessionUser } from '@/lib/server/auth';
import { setupState } from '@/lib/server/setup';

export const metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSessionUser()) redirect('/admin');
  const state = await setupState();
  const { next } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-bold text-forest-950">Sign in</h1>
      <p className="mb-6 mt-1 text-sm text-ink-500">VromonChokro admin</p>
      {state === 'open' ? (
        <p className="mb-6 rounded-md bg-river-50 px-3 py-2 text-sm text-river-800">No admin account exists yet. <Link className="font-semibold underline" href="/admin/setup">Run first-time setup</Link>.</p>
      ) : null}
      <LoginForm next={next} />
    </>
  );
}
