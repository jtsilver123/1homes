// The estimate a guest sees. The database recalculates it with the same rules (see quote() in the migration).
{
  const ok = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  const add = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
  const nights = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const today = () => new Date(Date.now() - 7 * 36e5).toISOString().slice(0, 10); // Cabo is UTC-7 all year
  const season = (S, d) => { const m = d.slice(5); return S.seasons.find(s => s.from <= s.to ? m >= s.from && m <= s.to : m >= s.from || m <= s.to); };
  const overlaps = (a, b, blocks) => blocks.some(x => a < x.end && b > x.start);
  function quote(S, checkin, checkout, guests, now = today()) {
    if (!ok(checkin) || !ok(checkout)) return { error: 'Choose an arrival and a departure date.' };
    const n = nights(checkin, checkout);
    if (n < 1) return { error: 'Departure must be after arrival.' };
    if (checkin < now) return { error: 'Arrival is in the past.' };
    if (nights(now, checkout) > S.maxAdvanceDays) return { error: 'Those dates are too far ahead to book online.' };
    if (!(guests >= 1 && guests <= S.maxGuests)) return { error: `The home sleeps up to ${S.maxGuests}.` };
    const groups = []; let min = S.minNights, room = 0;
    for (let i = 0; i < n; i++) {
      const s = season(S, add(checkin, i)), rate = s?.rate ?? S.baseRate, name = s?.name ?? 'Standard';
      min = Math.max(min, s?.minNights ?? 0); room += rate;
      const g = groups.find(g => g.name === name);
      g ? g.nights++ : groups.push({ name, rate, nights: 1 });
    }
    if (n < min) return { error: `These dates have a ${min}-night minimum.` };
    const cents = Math.round((room + S.cleaningFee) * (1 + S.taxRate) * 100 + 1e-6);
    return { nights: n, groups, room, cleaning: S.cleaningFee, tax: cents / 100 - room - S.cleaningFee, total: cents / 100 };
  }
  globalThis.PRICING = { ok, add, nights, today, season, overlaps, quote };
}
