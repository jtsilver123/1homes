import type { ReactNode } from 'react';

export const Done = ({ children }: { children: ReactNode }) => <div className="g-done"><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" /><path d="M15 25l6.5 6.5L34 18" /></svg>{children}</div>;
