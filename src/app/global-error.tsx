'use client';

/**
 * Root-layout error boundary.
 *
 * Catches failures in the root layout itself (which the segment error.tsx
 * cannot). Must render its own <html>/<body> because the root layout has
 * failed. Kept deliberately framework-light: no app providers available here.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, background: '#fff7ed' }}>
        <main
          style={{
            minHeight: '80vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem 1rem',
          }}
        >
          <div style={{ maxWidth: '28rem', textAlign: 'center' }}>
            <p style={{ fontSize: '3rem', fontWeight: 900, color: '#ea580c', margin: '0 0 0.75rem' }}>
              Oops
            </p>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 0.5rem' }}>
              Something went wrong
            </h1>
            <p style={{ color: '#57534e', margin: '0 0 1.5rem', lineHeight: 1.5 }}>
              The app hit an unexpected error. Your saved circles and orders are stored locally and
              should still be here when you reload.
              {error?.digest ? ' (Reference: ' + error.digest + ')' : ''}
            </p>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                background: '#ea580c',
                color: '#fff',
                border: 'none',
                borderRadius: '1rem',
                padding: '0.625rem 1.25rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
