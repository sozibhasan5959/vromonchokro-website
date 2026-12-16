/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { autoMigrate } = await import('./lib/server/auto-migrate');
    await autoMigrate();
    const { applyOwnerPin } = await import('./lib/server/owner-pin');
    await applyOwnerPin();
  }
}
