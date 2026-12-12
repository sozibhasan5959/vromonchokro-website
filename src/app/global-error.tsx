'use client';

import { useEffect } from 'react';

/**
 * Last-resort boundary. Without it a crash while rendering the page in the browser leaves a blank white
 * screen. This shows a calm message with a reload button and, in small print, the technical reason so
 * a screenshot of the page is enough to diagnose it.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <html lang="bn">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#fbfaf7', color: '#0c3326' }}>
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '2rem', textAlign: 'center' }}>
          <div style={{ maxWidth: 520 }}>
            <h1 style={{ fontSize: '1.6rem', margin: 0 }}>পেজটি লোড করা যায়নি</h1>
            <p style={{ color: '#4b5b53' }}>Something went wrong while loading this page. Please try again.</p>
            <button type="button" onClick={() => reset()} style={{ marginTop: 12, padding: '10px 22px', borderRadius: 8, border: 0, background: '#0c3326', color: '#fff', fontSize: 16, cursor: 'pointer' }}>
              Reload
            </button>
            <p style={{ marginTop: 28, fontSize: 12, color: '#7a867f', wordBreak: 'break-word' }}>
              {error.message ? `${error.name}: ${error.message}` : 'Unknown error'}{error.digest ? ` (digest ${error.digest})` : ''}
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
