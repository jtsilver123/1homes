'use client';
import { useId, useRef, type ReactNode } from 'react';

/** A small “?” that explains one word. It opens with a tap, so it works on phones, and closes with a tap anywhere else or when the page scrolls. Use it only where a word is not already explained beside it. */
export function Tip({ about, children }: { about: string; children: ReactNode }) {
  const id = useId(), at = useRef<HTMLButtonElement>(null), box = useRef<HTMLSpanElement>(null);
  const place = (open: boolean) => {
    const b = at.current, x = box.current; if (!open || !b || !x) return;
    const r = b.getBoundingClientRect(), w = x.offsetWidth, h = x.offsetHeight, below = r.bottom + 10 + h < innerHeight;
    x.style.left = `${Math.max(12, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 12))}px`;
    x.style.top = `${below ? r.bottom + 10 : Math.max(12, r.top - h - 10)}px`;
    addEventListener('scroll', () => { if (x.isConnected && x.matches(':popover-open')) x.hidePopover(); }, { once: true, capture: true });
  };
  return <span className="tip"><button ref={at} type="button" popoverTarget={id} aria-label={`About ${about}`}>?</button>
    <span ref={box} id={id} popover="auto" role="note" onToggle={e => place(e.newState === 'open')} onClick={e => { e.preventDefault(); e.stopPropagation(); }}>{children}</span></span>;
}
