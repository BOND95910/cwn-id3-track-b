/**
 * Next.js start-up hook (B14): prepare the database (schema + seeded test users) and start the
 * Outbox Dispatcher loop inside the `web` process (DESIGN 3.2 — no extra service).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.DISPATCHER_ENABLED === '0') return;
  const { ensureReady } = await import('./lib/bootstrap');
  const { startDispatcher } = await import('./dispatcher');
  void (async () => {
    for (let i = 0; ; i++) {
      try {
        await ensureReady();
        break;
      } catch (e) {
        console.error(`[instrumentation] database not ready (${i}): ${(e as Error).message}`);
        await new Promise((r) => setTimeout(r, 2_000));
      }
    }
    startDispatcher();
  })();
}
