'use client';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { anchor } from '@/lib/guides';

/** What is on this page, beside the words on a wide screen and in a small bar under the header on a phone. It follows the reader and marks where they are. */
export function Contents({ list }: { list: string[] }) {
  const [at, setAt] = useState(-1), [open, setOpen] = useState(false), nav = useRef<HTMLElement>(null), key = list.join('|');
  useEffect(() => {
    const parts = key.split('|').map(h => document.getElementById(anchor(h))), words = parts[0]?.parentElement; let due = 0;
    const look = () => {
      due = 0; if (!words || !nav.current) return;
      const line = 180, box = words.getBoundingClientRect();
      setAt(parts.reduce((last, p, i) => p && p.getBoundingClientRect().top <= line ? i : last, -1));
      nav.current.style.setProperty('--read', String(Math.min(1, Math.max(0, (line - box.top) / Math.max(1, box.height - innerHeight + line)))));
    };
    const soon = () => { due ||= requestAnimationFrame(look); };
    look(); addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon);
    return () => { cancelAnimationFrame(due); removeEventListener('scroll', soon); removeEventListener('resize', soon); };
  }, [key]);
  // The mark slides to the current line, and a long list keeps that line in view.
  useEffect(() => {
    const n = nav.current, ul = n?.querySelector('ul'), li = ul?.children[at] as HTMLElement | undefined; if (!n || !ul) return;
    n.style.setProperty('--y', `${li?.offsetTop ?? 0}px`); n.style.setProperty('--h', `${li?.offsetHeight ?? 0}px`);
    if (li && ul.scrollHeight > ul.clientHeight) ul.scrollTop = li.offsetTop - ul.clientHeight / 2;
  }, [at, open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!nav.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); nav.current?.querySelector('button')?.focus(); } };
    addEventListener('pointerdown', away); addEventListener('keydown', esc); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc); };
  }, [open]);
  const go = (e: MouseEvent, h: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const to = document.getElementById(anchor(h)); if (!to) return;
    e.preventDefault(); setOpen(false); history.replaceState(history.state, '', '#' + anchor(h)); to.scrollIntoView(); to.focus({ preventScroll: true });
  };
  return <nav className="g-toc" ref={nav} aria-label="On this page" data-open={open || undefined}>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><span>{at < 0 ? 'On this page' : list[at]}</span><small>{at < 0 ? `${list.length} parts` : `${at + 1} of ${list.length}`}</small><i aria-hidden="true" /></button>
    <p aria-hidden="true">On this page</p>
    <ul>{list.map((h, i) => <li key={h}><a href={'#' + anchor(h)} aria-current={i === at ? 'location' : undefined} onClick={e => go(e, h)}>{h}</a></li>)}</ul>
  </nav>;
}
