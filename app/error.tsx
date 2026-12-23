'use client';
import { useEffect } from 'react';

/** Shown if a page breaks. Nothing already saved is lost. */
export default function Broken({ error, reset }: { error: Error; reset(): void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main style={{ minHeight: '80vh', display: 'grid', placeContent: 'center', gap: 18, padding: 20, maxWidth: 560, margin: 'auto' }}>
    <h1>This page did not load</h1><p>Anything you already sent is safe. Please try again. If it still does not work, come back in a few minutes.</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}><button className="btn" onClick={reset}>Try again</button><a className="btn ghost" href="/">Go to the front page</a></div>
  </main>;
}
