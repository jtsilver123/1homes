/** Remembers, in this browser only, that an owner is signed in, so the guest pages can offer the way back. It opens nothing by itself. */
const KEY = 'admin-back';
export const owner = {
  here: () => { try { return !!localStorage.getItem(KEY); } catch { return false; } },
  set: (on: boolean) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch {} },
};

/** The stay an email's button was for, kept while its owner signs in. It is used once, within the hour. */
const FOR = 'admin-for';
export const later = {
  set: (q: string) => { try { localStorage.setItem(FOR, JSON.stringify({ q, at: Date.now() })); } catch {} },
  take: () => { try { const x = JSON.parse(localStorage.getItem(FOR) ?? 'null'); localStorage.removeItem(FOR); return x && Date.now() - x.at < 3600e3 ? String(x.q) : ''; } catch { return ''; } },
};
