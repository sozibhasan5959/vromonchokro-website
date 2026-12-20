/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureMigrated } = await import('./lib/server/auto-migrate');
    await ensureMigrated();
    const { moveOldUploads } = await import('./lib/server/upload-migrate');
    await moveOldUploads().catch(() => {});
  }
}
