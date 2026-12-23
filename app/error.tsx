'use client';
import { useEffect } from 'react';

/** Shown if a page breaks. Nothing already saved is lost. */
export default function Broken({ error, reset }: { error: Error; reset(): void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main style={{ minHeight: '80vh', display: 'grid', placeContent: 'center', gap: 18, padding: 20, maxWidth: 560, margin: 'auto' }}>
    <h1>Something went wrong here</h1><p>Anything you already sent or saved is safe. Try the page again, and write to us if it keeps happening.</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}><button className="btn" onClick={reset}>Try again</button><a className="btn ghost" href="/">Go to the front page</a></div>
  </main>;
}
