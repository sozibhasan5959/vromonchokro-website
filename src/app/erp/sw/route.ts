import { WORKER } from './worker';

export const dynamic = 'force-static';

/** /erp/sw: the ERP app's service worker. Never cached, so a new version reaches every phone at once. */
export function GET() {
  return new Response(WORKER, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Service-Worker-Allowed': '/erp',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
