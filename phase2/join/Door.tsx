const ARCH = 'M30 420V160a130 130 0 0 1 260 0v260z';

/** An arched double door above the sea. It opens a little with each step, and fully when they are welcomed. `open`: 0 to 1. */
export function Door({ open }: { open: number }) {
  return <svg className="j-door" viewBox="0 0 320 470" aria-hidden="true" style={{ '--open': open } as React.CSSProperties}>
    <defs>
      <clipPath id="j-arch"><path d={ARCH} /></clipPath>
      <linearGradient id="j-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c9d3cd" /><stop offset=".62" stopColor="#f3dfc3" /><stop offset="1" stopColor="#efc9a2" /></linearGradient>
      <linearGradient id="j-light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3dfc3" /><stop offset="1" stopColor="#f3dfc3" stopOpacity="0" /></linearGradient>
    </defs>
    <path className="j-glow" d="M30 420h260l30 50H0z" fill="url(#j-light)" />
    <g clipPath="url(#j-arch)">
      <rect x="30" y="30" width="260" height="290" fill="url(#j-sky)" />
      <circle className="j-sun" cx="160" cy="300" r="26" fill="#fff6e4" />
      <rect x="30" y="306" width="260" height="114" fill="#5f8285" />
      <path d="M118 326h84M132 344h56M104 366h112M140 390h40" stroke="#f3dfc3" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
      <g className="j-leaf j-left"><rect x="30" y="28" width="130" height="394" /><path d="M62 28v394M95 28v394M128 28v394" /><circle cx="148" cy="262" r="4.5" /></g>
      <g className="j-leaf j-right"><rect x="160" y="28" width="130" height="394" /><path d="M192 28v394M225 28v394M258 28v394" /><circle cx="172" cy="262" r="4.5" /></g>
    </g>
    <path className="j-frame" d={ARCH} />
  </svg>;
}
