/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureMigrated } = await import('./lib/server/auto-migrate');
    await ensureMigrated();
    const { moveOldUploads } = await import('./lib/server/upload-migrate');
    await moveOldUploads().catch(() => {});
    // Telegram messages that did not go out (network trouble, a restart) are tried again.
    const { sweepTelegram } = await import('./lib/server/booking-alerts');
    setInterval(() => { sweepTelegram().catch(() => {}); }, 60_000).unref?.();
  }
}
