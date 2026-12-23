{
  const $ = id => document.getElementById(id), P = PRICING;
  document.querySelectorAll('[data-name]').forEach(e => e.textContent = SITE.name);
  document.title = SITE.name + ' Cabo';
  $('demo').hidden = !STORE.demo;
  $('heroart').innerHTML = scene('hero', 'Living room opening to the bay and Land’s End');

  const rooms = [
    ['living', 'Living room', 'The glass folds back and the room becomes part of the terrace. A wraparound sofa faces the arch, so nobody argues about seats.'],
    ['kitchen', 'Kitchen and dining', 'A full kitchen with an island to gather around, and a long table for the fish you caught that morning.'],
    ['terrace', 'Terrace', 'Covered for the middle of the day, open to the breeze, with loungers and a firepit for after dinner.'],
    ['pool', 'Plunge pool', 'Your own water, with the bay behind it. Good before breakfast and better after the beach.'],
    ['primary', 'King bedrooms', 'Two rooms with king beds, cotton sheets and robes. Wake up and check the water from bed.'],
    ['twin', 'Third bedroom', 'Two double beds, for kids or for friends who travel well together.'],
    ['bath', 'Bathrooms', 'Three and a half of them, with rain showers and a freestanding tub in wood and stone.'],
  ];
  $('reel').innerHTML = rooms.map(([k, t, d]) => `<article><div class="pic">${scene(k, t)}</div><div class="cap"><h3>${t}</h3><p>${d}</p></div></article>`).join('');
  $('nav').innerHTML = rooms.map(r => `<button>${r[1]}</button>`).join('');
  const go = i => $('reel').scrollTo({ left: $('reel').children[Math.max(0, Math.min(rooms.length - 1, i))].offsetLeft - $('reel').children[0].offsetLeft, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  let at = -1;
  const mark = () => { const n = Math.round($('reel').scrollLeft / ($('reel').children[0].offsetWidth + 16)); if (n === at) return; at = n; [...$('nav').children].forEach((b, i) => b.setAttribute('aria-current', i === n)); const b = $('nav').children[n]; $('nav').scrollTo({ left: b.offsetLeft - $('nav').offsetLeft - 20, behavior: 'smooth' }); };
  [...$('nav').children].forEach((b, i) => b.onclick = () => go(i));
  $('reel').onscroll = mark; mark();
  $('reel').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); go(at + d); } };

  const times = ['morning', 'afternoon', 'sunset', 'night'], root = document.documentElement;
  $('time').innerHTML = times.map(t => `<button data-t="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
  const light = t => { root.dataset.time = t; [...$('time').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); };
  $('time').onclick = e => e.target.dataset.t && light(e.target.dataset.t); light('afternoon');

  $('yr').innerHTML = [...'JFMAMJJASOND'].map(m => `<span>${m}</span>`).join('') + [['1/5', 'Humpback whales', '#2f6f7d'], ['12/13', '', '#2f6f7d'], ['5/8', 'Warm, dry, quieter', '#8a6547'], ['8/11', 'Hottest, warmest sea', '#a9502f'], ['10/12', 'Marlin season', '#3d342b']].map(([c, t, b], i) => `<i style="grid-column:${c};grid-row:${[2, 2, 3, 2, 3][i]};background:${b}">${t}</i>`).join('');

  // Booking
  let S = SITE.demo, blocks = [], guests = 2, a = '', b = '', month = P.today().slice(0, 7) + '-01', ready = false;
  const DK = 'casa-draft', f = ['name', 'email', 'phone', 'msg'];
  const keep = () => { try { sessionStorage.setItem(DK, JSON.stringify({ a, b, guests, v: f.map(k => $('f-' + k).value) })); } catch {} };
  try { const d = JSON.parse(sessionStorage.getItem(DK)); if (d && (!d.a || d.a >= P.today())) { ({ a, b, guests } = d); f.forEach((k, i) => $('f-' + k).value = d.v[i]); if (a) month = a.slice(0, 7) + '-01'; } } catch {}
  const shift = n => { const d = new Date(month); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
  const last = () => P.add(P.today(), S.maxAdvanceDays);
  function draw() {
    $('mon').textContent = fmt(month, { month: 'long', year: 'numeric' });
    $('prev').disabled = month <= P.today(); $('next').disabled = shift(1) > last();
    const n = P.nights(month, shift(1)), picking = a && !b, stop = picking && blocks.map(x => x.start).filter(s => s >= P.add(a, 1)).sort()[0];
    let h = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<small>${d}</small>`).join('') + '<span></span>'.repeat(new Date(month).getUTCDay());
    for (let i = 0; i < n; i++) {
      const d = P.add(month, i), busy = blocks.some(x => d >= x.start && d < x.end), out = picking && d > a && (!stop || d <= stop);
      const off = !ready || d < P.today() || d > last() || (busy && !out);
      h += `<button data-d="${d}" ${off ? 'disabled' : ''} class="${d === a || d === b ? 'end' : a && b && d > a && d < b ? 'mid' : ''}" aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}${busy ? ', taken' : ''}">${i + 1}</button>`;
    }
    $('days').innerHTML = h;
    if (ready) $('calmsg').textContent = !a ? 'Choose your arrival date. Crossed-out nights are taken.' : !b ? `Arriving ${fmt(a)}. Now choose your departure.` : `${fmt(a, { weekday: 'short', month: 'short', day: 'numeric' })} to ${fmt(b, { weekday: 'short', month: 'short', day: 'numeric' })}`;
    $('gn').textContent = guests; $('gm').disabled = guests < 2; $('gp').disabled = guests >= S.maxGuests;
    const q = a && b && P.quote(S, a, b, guests), ln = (l, v, c = '') => `<div class="ln ${c}"><span>${l}</span><span>${v}</span></div>`;
    $('price').innerHTML = !q ? `<p class="small">From ${usd(Math.min(S.baseRate, ...S.seasons.map(s => s.rate)))} a night. Pick dates to see the full price.</p>` : q.error ? `<p class="err">${esc(q.error)}</p>` :
      q.groups.map(g => ln(`${g.nights} ${g.nights > 1 ? 'nights' : 'night'} at ${usd(g.rate)}`, usd(g.rate * g.nights))).join('') + ln('Cleaning', usd(q.cleaning)) + (S.taxRate ? ln('Taxes', usd(q.tax)) : '') + ln('Total', usd(q.total), 'tot') + (S.taxRate ? '' : '<p class="small">Taxes not included.</p>') + (S.sample ? '<p class="small">Sample rates.</p>' : '');
    $('go').disabled = !q || !!q.error; keep();
  }
  $('days').onclick = e => { const d = e.target.dataset?.d; if (!d) return; if (!a || b || d <= a) { a = d; b = ''; } else b = d; draw(); document.querySelector(`[data-d="${d}"]`)?.focus({ preventScroll: true }); };
  $('prev').onclick = () => { month = shift(-1); draw(); }; $('next').onclick = () => { month = shift(1); draw(); };
  $('gm').onclick = () => { guests--; draw(); }; $('gp').onclick = () => { guests++; draw(); };
  $('form').oninput = keep;
  async function refresh() {
    try { const s = await STORE.getSite(); S = s.settings; blocks = s.blocks; ready = true; if (b && P.overlaps(a, b, blocks)) a = b = ''; }
    catch { ready = false; $('calmsg').textContent = 'Availability did not load. Please refresh the page.'; }
    $('cancel').textContent = S.cancellation; $('go').textContent = S.instantBook ? 'Book and pay' : 'Request these dates';
    $('note').textContent = S.instantBook ? 'You pay by card on the next page.' : 'You won’t be charged. The owners reply by email to confirm and arrange payment.';
    $('mail').innerHTML = S.contactEmail ? `<a href="mailto:${esc(S.contactEmail)}">${esc(S.contactEmail)}</a>` : '';
    draw();
  }
  $('form').onsubmit = async e => {
    e.preventDefault(); $('go').disabled = true; $('ferr').textContent = '';
    try {
      const r = await STORE.request({ checkin: a, checkout: b, guests, name: $('f-name').value, email: $('f-email').value, phone: $('f-phone').value, message: $('f-msg').value });
      if (r.url) { location.href = r.url; return; }
      $('done').innerHTML = `<h3>Your request is in</h3><p>${fmt(a)} to ${fmt(b)}, ${guests} ${guests > 1 ? 'guests' : 'guest'}, ${usd(r.total)}. ${STORE.demo ? 'In this preview it goes to the <a href="#admin">owner side</a> in this browser.' : 'We’ll reply to ' + esc($('f-email').value) + '.'}</p>`;
      $('form').hidden = true; $('done').hidden = false; $('form').reset(); a = b = ''; keep(); $('price').innerHTML = '';
    } catch (x) { $('ferr').textContent = x.message; await refresh(); }
    finally { $('go').disabled = !(a && b); }
  };
  globalThis.refreshSite = refresh; refresh();
  if (location.hash === '#booked') { $('form').hidden = true; $('done').hidden = false; $('done').innerHTML = '<h3>Thank you</h3><p>Stripe is emailing your receipt. Your dates are confirmed once the payment clears.</p>'; $('book').scrollIntoView(); }
}
