{
  const el = document.getElementById('admin'), site = document.getElementById('site'), P = PRICING, $ = s => el.querySelector(s);
  let tab = 'Bookings', B = [], C = [], S, month = P.today().slice(0, 7) + '-01', on = false;
  const active = b => ['confirmed', 'blocked', 'hold'].includes(b.status), dates = b => `${fmt(b.checkin)} to ${fmt(b.checkout)}`;
  const from = b => C.find(c => c.id === b.channel)?.name ?? 'Direct';
  const hue = { Airbnb: '#d8405a', Vrbo: '#1f5fbf', 'Booking.com': '#12408f', 'Plum Guide': '#6b2f56', Houfy: '#2b7a6b', 'Furnished Finder': '#9a5b13', Google: '#3a7a3f', 'Marriott Homes & Villas': '#8c2f2a', Craigslist: '#5a3a8c', '1 Homes': '#55504a', Direct: '#1d1c1a' };
  const badge = n => `<span class="bd">${SITE.logos?.[n] ? `<img src="${esc(SITE.logos[n])}" alt="">` : `<i style="background:${hue[n] ?? '#625d55'}">${esc(n === 'Direct' ? 'D' : n.split(/[ .]+/).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</i>`}${esc(n)}</span>`;
  const fee = b => Math.round(b.total * (b.fee_pct || 0)) / 100;
  const label = { request: 'Request', hold: 'Paying now', confirmed: 'Confirmed', blocked: 'Blocked', declined: 'Declined', cancelled: 'Cancelled', expired: 'Expired', conflict: 'Double booked' };
  const css = `<style>
  #admin{min-height:100vh;background:#f6f4f0}#admin h2{font-size:26px;letter-spacing:.04em;margin:36px 0 14px}.ab{background:var(--ink);color:#fff;padding:10px max(3vw,16px);display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px}.ab b{font-weight:500;letter-spacing:.12em;text-transform:uppercase;margin-right:auto}.ab a,.ab .q{color:#fff;background:none;border:0;padding:10px 0;min-height:44px}
  .tabs{display:flex;overflow-x:auto;border-bottom:1px solid var(--line);padding:0 max(3vw,16px);background:#fff}.tabs button{flex:none;background:none;border:0;border-bottom:3px solid transparent;color:var(--mute);padding:14px 16px}.tabs button[aria-current=true]{color:var(--ink);border-color:var(--sea)}.am{max-width:1160px;margin:auto;padding:8px max(3vw,16px) 80px}
  .st{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line);border:1px solid var(--line);margin-top:24px}.st div{background:#fff;padding:16px}.st b{display:block;font-size:28px;font-weight:500;line-height:1.2}.rq{background:#fff;border:1px solid var(--line);padding:18px;margin-bottom:12px;display:flex;flex-wrap:wrap;gap:12px 24px;justify-content:space-between;align-items:center}.rq.bad{border:2px solid #9d2b16}.rq div:last-child,.acts{display:flex;gap:8px;flex-wrap:wrap}
  .bd{display:inline-flex;align-items:center;gap:8px}.bd i,.bd img{width:28px;height:28px;flex:none;border-radius:50%;color:#fff;font:500 13px/28px Jost,sans-serif;text-align:center;object-fit:contain}.src{display:grid;gap:12px}.src div{display:grid;grid-template-columns:170px 1fr 190px;gap:14px;align-items:center}.bar{height:26px;background:var(--stone);display:flex}.bar s{background:var(--sea)}.bar u{background:#c8743f}.row{display:grid;grid-template-columns:1.2fr 1.3fr 1fr .8fr 1.1fr;gap:10px;width:100%;background:#fff;color:var(--ink);border:0;border-bottom:1px solid var(--line);text-align:left;padding:14px 16px;align-items:center;font-weight:400}.row:hover{background:var(--stone)}.row span:last-child{text-align:right}.tag{color:var(--sea);font-weight:500}.blocked .tag,.closed .tag{color:var(--mute)}.conflict .tag{color:#9d2b16}
  .mo{display:grid;grid-template-columns:repeat(7,1fr);gap:1px;background:var(--line);border:1px solid var(--line)}.mo small{background:#fff;padding:6px;text-align:center}.mo div,.mo button{background:#fff;min-height:84px;padding:6px;border:0;color:var(--ink);display:block;text-align:left;font-size:14px;overflow:hidden}.mo button{font-weight:400}.mo em{display:block;font-style:normal;margin-top:6px;padding:3px 6px;background:var(--sea);color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mo .blocked em{background:#8c8478}.mo .ch em{background:#8a5a34}.mh{display:flex;align-items:center;gap:12px;margin:28px 0 14px}.mh h2{margin:0!important;margin-right:auto!important}
  .f{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:14px}.card{background:#fff;border:1px solid var(--line);padding:20px;margin-bottom:14px}.card .hd{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin-bottom:14px}.card .hd h3{margin-right:auto}.sw{display:flex;gap:10px;align-items:center;color:var(--ink);font-size:16px}.sw input{width:22px;min-height:22px;margin:0;accent-color:var(--sea)}.sea{display:grid;grid-template-columns:1.4fr repeat(4,1fr) auto;gap:10px;align-items:end;padding:12px 0;border-top:1px solid var(--line)}
  dialog{border:0;padding:0;width:min(640px,calc(100vw - 24px));color:var(--ink)}dialog::backdrop{background:#1d1c1a99}dialog form{padding:24px;display:grid;gap:14px}.in1{max-width:380px;margin:12vh auto;padding:0 16px;display:grid;gap:14px}#msg{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--ink);color:#fff;padding:12px 20px;z-index:9;max-width:92vw}#msg.err{background:#9d2b16}
  @media(max-width:700px){.mh{flex-wrap:wrap}.mh h2{flex:1 1 100%}.st{grid-template-columns:1fr 1fr}.row{grid-template-columns:1fr auto}.row span:nth-child(3){color:var(--mute)}.row span:last-child{text-align:left}.src div{grid-template-columns:1fr auto}.src .bar{grid-column:1/-1;grid-row:2}.mo div,.mo button{min-height:62px;padding:4px}.mo em{padding:2px 3px;font-size:13px}.sea{grid-template-columns:1fr 1fr}}
  </style>`;
  let timer; const say = (t, bad) => { let m = document.getElementById('msg'); if (!m) { m = document.createElement('div'); m.id = 'msg'; m.setAttribute('role', 'status'); } (el.querySelector('dialog[open]') ?? el).append(m); m.className = bad ? 'err' : ''; m.textContent = t; clearTimeout(timer); timer = setTimeout(() => m.remove(), 5000); };
  const act = async (f, done) => { try { await f(); await reload(); if (done) say(done); return true; } catch (e) { say(e.message, true); return false; } };
  const copy = async t => { try { await navigator.clipboard.writeText(t); say('Copied'); } catch { say('Copy was blocked. Select the text instead.', true); } };
  const reload = async () => { const [b, c, s] = await Promise.all([STORE.list(), STORE.channels(), STORE.getSite()]); B = b.sort((x, y) => x.checkin < y.checkin ? -1 : 1); C = c; S = s.settings; paint(); refreshSite(); };

  function signIn() {
    el.innerHTML = css + `<form class="in1"><h2 style="margin:0">Owner sign-in</h2><label>Email<input id="a-email" type="email" autocomplete="username" required></label><label>Password<input id="a-pass" type="password" autocomplete="current-password" required></label><button>Sign in</button><p class="err" role="alert"></p><a href="#">Back to the site</a></form>`;
    $('form').onsubmit = async e => { e.preventDefault(); const b = $('button'); b.disabled = true; try { await STORE.signIn($('#a-email').value, $('#a-pass').value); await reload(); } catch (x) { $('.err').textContent = x.message; b.disabled = false; } };
  }
  const row = b => `<button class="row ${b.status} ${active(b) ? '' : 'closed'}" data-b="${b.id}"><b style="font-weight:500">${esc(b.name || 'No name')}</b><span>${dates(b)}</span><span>${b.status === 'blocked' ? '' : badge(from(b))}</span><span class="tag">${label[b.status]}</span><span>${+b.total ? `${usd(b.total - fee(b))} kept<br><span class="small">${usd(b.total)}, fee ${usd(fee(b))}</span>` : b.channel ? '<span class="small">Add the price</span>' : ''}</span></button>`;
  const srcs = sold => {
    const by = {}; sold.forEach(b => { const s = by[from(b)] ??= [0, 0, 0]; s[0]++; s[1] += +b.total; s[2] += fee(b); });
    const l = Object.entries(by).sort((a, b) => b[1][1] - a[1][1]), max = Math.max(1, ...l.map(x => x[1][1]));
    return l.length ? `<h2>Where upcoming stays come from</h2><div class="card src">${l.map(([n, [c, t, f]]) => `<div>${badge(n)}<span class="bar"><s style="width:${(t - f) / max * 100}%"></s><u style="width:${f / max * 100}%"></u></span><span>${c} ${c > 1 ? 'stays' : 'stay'}, ${usd(f)} in fees</span></div>`).join('')}<p class="small">Teal is what you keep; orange is the platform’s fee. Card processing on direct stays is not included.</p></div>` : '';
  };
  const views = {
    Bookings() {
      const t = P.today(), up = B.filter(b => active(b) && b.checkout >= t), req = B.filter(b => b.status === 'request' && b.checkin >= t), bad = B.filter(b => b.status === 'conflict'), sold = up.filter(b => b.status === 'confirmed');
      const e90 = P.add(t, 90), n90 = sold.reduce((n, b) => n + Math.max(0, P.nights(b.checkin < t ? t : b.checkin, b.checkout > e90 ? e90 : b.checkout)), 0)
      const rest = B.filter(b => !up.includes(b) && !req.includes(b) && !bad.includes(b)).reverse();
      return `<div class="st"><div><b>${sold[0] ? fmt(sold[0].checkin) : 'None'}</b>next arrival</div><div><b>${n90} of 90</b>nights booked ahead</div><div><b>${usd(sold.reduce((n, b) => n + b.total - fee(b), 0))}</b>you keep, upcoming</div><div><b>${usd(sold.reduce((n, b) => n + fee(b), 0))}</b>platform fees, upcoming</div></div>
      ${bad.length ? '<h2>Double booked</h2>' + bad.map(b => `<div class="rq bad"><div><h3>${esc(b.name || 'Guest')}, ${dates(b)}</h3>From ${esc(from(b))}. These dates overlap another stay. Cancel one with the guest, then dismiss this.</div><div><button data-b="${b.id}" class="ghost">Open</button><button data-set="declined" data-id="${b.id}">Dismiss</button></div></div>`).join('') : ''}
      <h2>Waiting for your reply</h2>${req.map(b => `<div class="rq"><div><h3>${esc(b.name)}, ${dates(b)}</h3>${b.guests} guests, ${usd(b.total)}${b.message ? `<br><span class="small">“${esc(b.message)}”</span>` : ''}</div><div><button class="ghost" data-b="${b.id}">Open</button><button class="ghost" data-set="declined" data-id="${b.id}">Decline</button><button data-set="confirmed" data-id="${b.id}">Approve</button></div></div>`).join('') || '<p>No open requests.</p>'}
      <div class="mh"><h2>Upcoming</h2><button class="ghost" data-new="blocked">Block dates</button><button data-new="confirmed">Add booking</button></div>${up.map(row).join('') || '<p>Nothing booked yet.</p>'}
      ${srcs(sold)}
      ${rest.length ? `<details style="margin-top:28px"><summary style="padding:12px 0;cursor:pointer">Past and closed (${rest.length})</summary>${rest.map(row).join('')}</details>` : ''}`;
    },
    Calendar() {
      const nx = new Date(month); nx.setUTCMonth(nx.getUTCMonth() + 1); const n = P.nights(month, nx.toISOString().slice(0, 10));
      let h = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<small>${d}</small>`).join('') + '<div></div>'.repeat(new Date(month).getUTCDay());
      for (let i = 0; i < n; i++) { const d = P.add(month, i), b = B.find(b => active(b) && d >= b.checkin && d < b.checkout); h += b ? `<button data-b="${b.id}" class="${b.status} ${b.channel ? 'ch' : ''}">${i + 1}<em>${esc(b.name || label[b.status])}</em></button>` : `<button data-day="${d}" aria-label="Block ${fmt(d)}">${i + 1}</button>`; }
      return `<div class="mh"><h2>${fmt(month, { month: 'long', year: 'numeric' })}</h2><button class="ghost" data-m="-1" aria-label="Previous month">‹</button><button class="ghost" data-m="1" aria-label="Next month">›</button></div><div class="mo">${h}</div><p class="small" style="margin-top:12px">Tap a free day to block it, or a stay to open it.</p>`;
    },
    Channels() {
      const ex = S.baseRate * 5;
      return `<div class="mh"><h2>Channels</h2><button id="sync">Sync now</button></div><p style="max-width:44em;margin-bottom:20px">A stay booked on any linked channel blocks the dates everywhere. Switch a channel off and its calendar link shows every date as taken, so nobody can book there. Channels pick up changes on their own schedule, often a few hours later.</p>
      ${C.map(c => `<form class="card" data-c="${esc(c.id)}"><div class="hd"><h3>${badge(c.name)}</h3><label class="sw"><input type="checkbox" name="live" ${c.live ? 'checked' : ''}>${c.kind === 'manual' ? 'Using it' : 'Open for booking'}</label></div>${c.note ? `<p style="margin-bottom:12px">${esc(c.note)}</p>` : ''}<p style="margin:0">${c.fee == null ? 'Add the fee to see what you keep.' : `On a 5-night ${usd(ex)} stay, the platform takes ${usd(ex * c.fee / 100)} and you keep ${usd(ex * (1 - c.fee / 100))}.`}</p><details ${c.import_url || c.last_error ? 'open' : ''}><summary style="cursor:pointer;padding:12px 0">Fee and links</summary><div class="f"><label>Fee, %<input name="fee" type="number" min="0" max="100" step="0.01" value="${c.fee ?? ''}" placeholder="Add the fee"></label><label>Listing link<input name="listing_url" type="url" value="${esc(c.listing_url)}"></label></div>
      ${c.kind === 'calendar' ? `<div class="f" style="margin-top:14px"><label>Their calendar link (iCal)<input name="import_url" type="url" value="${esc(c.import_url)}" placeholder="https://"></label><label>Your calendar link, to paste there<input readonly value="${esc(STORE.exportUrl(c))}"></label></div><p class="${c.last_error ? 'err' : 'small'}" style="margin-top:10px">${c.last_error ? 'Last sync failed: ' + esc(c.last_error) : c.last_sync ? 'Synced ' + new Date(c.last_sync).toLocaleString() : 'Not synced yet.'}</p>` : '<p class="small">No calendar link, so this switch is only your own record.</p>'}
      <div class="acts" style="margin-top:12px"><button>Save</button>${c.kind === 'calendar' ? `<button type="button" class="ghost" data-copy="${esc(STORE.exportUrl(c))}">Copy your link</button>` : ''}${c.listing_url.startsWith('https://') ? `<a class="btn ghost" href="${esc(c.listing_url)}" target="_blank" rel="noopener">Open listing</a>` : ''}</div></details></form>`).join('')}
      <form class="card" id="addc"><h3>Add a channel</h3><div class="f" style="margin-top:12px"><label>Name<input id="c-name" maxlength="60" required placeholder="Booking.com"></label></div><div class="acts" style="margin-top:12px"><button>Add</button></div></form>`;
    },
    Rates() {
      const num = (k, l, step = 1, v = S[k]) => `<label>${l}<input id="r-${k}" type="number" min="0" step="${step}" value="${v}" required></label>`;
      return `<form id="rates"><h2>Rates</h2><div class="card"><div class="f">${num('baseRate', 'Standard night, $')}${num('cleaningFee', 'Cleaning, $')}${num('taxRate', 'Tax, %', 0.01, +(S.taxRate * 100).toFixed(4))}${num('minNights', 'Minimum nights')}${num('maxGuests', 'Most guests')}${num('maxAdvanceDays', 'Bookable days ahead')}</div></div>
      <h2>Seasons</h2><div class="card"><p class="small">Dates are month-day, such as 12-20. If two seasons overlap, the higher one in the list wins.</p><div id="seas">${S.seasons.map(sea).join('')}</div><button type="button" class="ghost" id="adds">Add season</button></div>
      <h2>Booking</h2><div class="card f" style="grid-template-columns:1fr"><label>Cancellation terms<textarea id="r-cancellation" rows="2" maxlength="300">${esc(S.cancellation)}</textarea></label><label>Contact email shown to guests<input id="r-contactEmail" type="email" value="${esc(S.contactEmail)}"></label><label class="sw"><input type="checkbox" id="r-real" ${S.sample ? '' : 'checked'}>These rates and terms are real, not samples</label><label class="sw"><input type="checkbox" id="r-instantBook" ${S.instantBook ? 'checked' : ''}>Take payment online without approval (needs Stripe)</label></div><button>Save rates</button></form>`;
    },
  };
  const sea = s => `<div class="sea"><label>Name<input data-k="name" required maxlength="40" value="${esc(s.name)}"></label><label>From<input data-k="from" required pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" value="${esc(s.from)}"></label><label>To<input data-k="to" required pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" value="${esc(s.to)}"></label><label>Night, $<input data-k="rate" type="number" min="1" required value="${+s.rate || ''}"></label><label>Min nights<input data-k="minNights" type="number" min="1" required value="${+s.minNights || 1}"></label><button type="button" class="ghost" data-rm>Remove</button></div>`;

  function paint() {
    const y = scrollY;
    el.innerHTML = css + `<header class="ab"><b>${esc(SITE.name)}</b>${STORE.demo ? '<span>Demo with sample bookings</span>' : ''}<a href="#">View site</a>${STORE.demo ? '' : '<button class="q" id="out">Sign out</button>'}</header><nav class="tabs">${Object.keys(views).map(t => `<button data-tab="${t}" aria-current="${t === tab}">${t}</button>`).join('')}</nav><main class="am">${views[tab]()}</main>`;
    scrollTo(0, y);
  }
  function edit(b) {
    const isNew = !b.id, d = document.createElement('dialog'), inp = (k, l, t = 'text', x = '') => `<label>${l}<input id="e-${k}" type="${t}" value="${esc(b[k] ?? '')}" ${x}></label>`;
    d.innerHTML = `<form><h3>${isNew ? (b.status === 'blocked' ? 'Block dates' : 'Add booking') : esc(b.name || label[b.status])}</h3>${isNew ? '' : `<p class="small">${esc(from(b))}${b.message ? `: “${esc(b.message)}”` : ''}</p>`}<div class="f">${inp('checkin', 'Arrival', 'date', 'required')}${inp('checkout', 'Departure', 'date', 'required')}</div><div class="f">${inp('name', b.status === 'blocked' ? 'Reason' : 'Name')}<label>Status<select id="e-status">${Object.keys(label).filter(k => ['request', 'confirmed', 'blocked', 'declined', 'cancelled', b.status].includes(k)).map(k => `<option value="${k}" ${k === b.status ? 'selected' : ''}>${label[k]}</option>`).join('')}</select></label></div>
    <div class="f">${inp('email', 'Email', 'email')}${inp('phone', 'Phone', 'tel')}${inp('guests', 'Guests', 'number', 'min="1" max="20"')}</div><div class="f">${inp('total', 'Total, $', 'number', 'min="0" step="0.01"')}${inp('paid', 'Paid, $', 'number', 'min="0" step="0.01"')}</div><div class="f"><label>Source<select id="e-channel" ${b.uid ? 'disabled' : ''}><option value="">Direct</option>${C.map(c => `<option value="${esc(c.id)}" ${c.id === b.channel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>${inp('fee_pct', 'Platform fee, %', 'number', 'min="0" max="100" step="0.01"')}</div><label>Private notes<textarea id="e-notes" rows="2">${esc(b.notes)}</textarea></label>${b.uid ? '<p class="small">Dates and status follow the channel’s calendar. Change or cancel the stay there.</p>' : ''}<p class="err" role="alert"></p><div class="acts"><button>Save</button><button type="button" class="ghost" data-x>Close</button>${b.status === 'confirmed' && b.email ? '<button type="button" class="ghost" data-reply>Copy confirmation email</button>' : ''}</div></form>`;
    el.append(d); d.showModal();
    const v = k => d.querySelector('#e-' + k).value;
    d.querySelector('#e-channel').onchange = () => { d.querySelector('#e-fee_pct').value = C.find(c => c.id === v('channel'))?.fee ?? 0; };
    d.onclose = () => d.remove(); d.querySelector('[data-x]').onclick = () => d.close();
    const r = d.querySelector('[data-reply]');
    if (r) r.onclick = () => copy(`Hi ${b.name.split(' ')[0]},\n\nYour stay at ${SITE.name} is confirmed: ${fmt(b.checkin, { weekday: 'long', month: 'long', day: 'numeric' })} to ${fmt(b.checkout, { weekday: 'long', month: 'long', day: 'numeric' })}${b.guests ? `, ${b.guests} guests` : ''}.\n\nTotal: ${usd(b.total)}${b.total - b.paid > 0 ? `\nStill due: ${usd(b.total - b.paid)}` : '\nPaid in full.'}\n\nCheck-in is from 3 pm and check-out is by 12 pm. Reply here with your flight details and any questions.`);
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const er = d.querySelector('.err');
      if (v('checkout') <= v('checkin')) { er.textContent = 'Departure must be after arrival.'; return; }
      const n = { checkin: v('checkin'), checkout: v('checkout'), name: v('name'), status: v('status'), email: v('email'), phone: v('phone'), guests: +v('guests') || null, total: +v('total') || 0, paid: +v('paid') || 0, channel: v('channel') || null, fee_pct: +v('fee_pct') || 0, notes: v('notes') };
      try { await (isNew ? STORE.insert(n) : STORE.update(b.id, n)); d.close(); await reload(); say('Saved'); } catch (x) { er.textContent = x.message; }
    };
  }
  el.onclick = async e => {
    const t = e.target.closest('button'); if (!t || t.closest('dialog')) return; const D = t.dataset;
    if (D.tab) { tab = D.tab; paint(); scrollTo(0, 0); }
    else if (D.b) edit(B.find(b => b.id === D.b));
    else if (D.set) { t.disabled = true; const ok = await act(() => STORE.update(D.id, { status: D.set }), D.set === 'confirmed' ? 'Approved. The dates are blocked; now email the guest.' : 'Done'); if (!ok) t.disabled = false; else if (D.set === 'confirmed') edit(B.find(b => b.id === D.id)); }
    else if (D.new) edit({ status: D.new, checkin: '', checkout: '' });
    else if (D.day) edit({ status: 'blocked', checkin: D.day, checkout: P.add(D.day, 1) });
    else if (D.m) { const d = new Date(month); d.setUTCMonth(d.getUTCMonth() + +D.m); month = d.toISOString().slice(0, 10); paint(); }
    else if (D.copy) copy(D.copy);
    else if ('rm' in D) t.closest('.sea').remove();
    else if (t.id === 'adds') $('#seas').insertAdjacentHTML('beforeend', sea({ name: '', from: '', to: '', minNights: S.minNights }));
    else if (t.id === 'sync') { t.disabled = true; let r; if (await act(async () => { r = await STORE.sync(); })) { const bad = r.filter(x => !x.ok); say(!r.length ? 'Add a calendar link first.' : bad.length ? `Could not read ${bad.map(x => x.name).join(', ')}.` : 'All calendars are up to date.', !!bad.length); } else t.disabled = false; }
    else if (t.id === 'out') { await STORE.signOut(); signIn(); }
  };
  el.addEventListener('submit', async e => {
    const f = e.target; if (f.closest('dialog')) return;
    if (f.dataset.c) { e.preventDefault(); const p = { live: f.live.checked, fee: f.fee.value === '' ? null : +f.fee.value, listing_url: f.listing_url.value }; if (f.import_url) p.import_url = f.import_url.value.trim().replace(/^webcal:/, 'https:'); act(() => STORE.updateChannel(f.dataset.c, p), 'Saved'); }
    else if (f.id === 'addc') { e.preventDefault(); act(() => STORE.addChannel($('#c-name').value.trim()), 'Added'); }
    else if (f.id === 'rates') {
      e.preventDefault(); const v = k => +$('#r-' + k).value;
      const s = { ...S, seasons: [...f.querySelectorAll('.sea')].map(r => Object.fromEntries([...r.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.type === 'number' ? +i.value : i.value]))), cancellation: $('#r-cancellation').value, contactEmail: $('#r-contactEmail').value, sample: !$('#r-real').checked, instantBook: $('#r-instantBook').checked, taxRate: v('taxRate') / 100 };
      for (const k of ['baseRate', 'cleaningFee', 'minNights', 'maxGuests', 'maxAdvanceDays']) s[k] = v(k);
      act(() => STORE.saveSettings(s), 'Rates saved. The site shows them now.');
    }
  });
  el.addEventListener('change', e => { if (e.target.name === 'live') e.target.form.requestSubmit(); });
  async function route() {
    const want = location.hash === '#admin'; if (want === on) return; on = want;
    el.hidden = !on; site.hidden = on;
    if (!on) { el.innerHTML = ''; if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView(); else scrollTo(0, 0); return; }
    el.innerHTML = css + '<p style="padding:40px">Loading…</p>'; scrollTo(0, 0);
    try { await STORE.session() ? await reload() : signIn(); } catch (e) { el.innerHTML = css + `<div class="in1"><p class="err">${esc(e.message)}</p><a href="#">Back to the site</a></div>`; }
  }
  addEventListener('hashchange', route); route();
}
