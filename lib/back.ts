/** Remembers, in this browser only, that an owner is signed in, so the guest pages can offer the way back. It opens nothing by itself. */
const KEY = 'admin-back';
export const owner = {
  here: () => { try { return !!localStorage.getItem(KEY); } catch { return false; } },
  set: (on: boolean) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch {} },
};
