'use client';
import { useEffect, useState } from 'react';
import { useHome } from './HomeInfo';

export function Header() {
  const { name } = useHome();
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const f = () => setSolid(scrollY > 80);
    f(); addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  return <header className={`top ${solid ? 'solid' : ''}`}>
    <nav aria-label="Main"><a href="#home">The home</a><a href="#place">Médano Beach</a></nav>
    <a className="mark" href="#">{name}</a><a className="btn" href="#book">Check dates</a>
  </header>;
}
