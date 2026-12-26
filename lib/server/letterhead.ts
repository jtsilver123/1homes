/** The one design every email wears. It is made from the email's own plain words, which still go along for apps that show only text. */
export interface Dress { subject: string; text: string; /** The heading. Without one, the subject is used. */ title?: string; /** The stay at a glance. */ facts?: [string, string][]; /** A photo of the home, for guests. Its whole address. */ photo?: string }

const C = { ground: '#f1ede4', card: '#ffffff', ink: '#22201c', mute: '#5f594f', line: '#ddd5c6', sea: '#56613f' };
const FONT = `font-family:Jost,Futura,'Century Gothic','Avenir Next',Helvetica,Arial,sans-serif`;
const esc = (t: string) => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const lines = (t: string) => esc(t).replace(/\n/g, '<br>');
/** Links in our own or an owner's words can be tapped. What a guest wrote stays plain. */
const linked = (t: string) => t.split(/(https:\/\/[^\s<>"”]*[^\s<>"”.,;:!?)])/).map((x, i) => i % 2 ? `<a href="${esc(x)}" style="color:${C.sea}">${esc(x)}</a>` : lines(x)).join('');
/** What a button to one of our own pages says. */
const label = (path: string) => path.includes('?mine=') ? 'Take my words down' : path.includes('#write') ? 'Read and answer' : path.startsWith('/stay/') ? 'Open your private page' : path.includes('&stay=') ? 'Open this stay' : path.startsWith('/admin') ? 'Open your admin' : path === '/jobs' ? 'See your jobs' : path === '/join' ? 'Open your application' : path === '/sign-in' ? 'Sign in' : 'Open';

const P = `margin:0 0 18px;font-size:17px;line-height:1.6;color:${C.ink}`;
const row = ([k, v]: [string, string]) => `<tr><td style="padding:12px 16px 12px 0;border-top:1px solid ${C.line};font-size:15px;line-height:1.4;color:${C.mute};vertical-align:top;width:34%">${esc(k)}</td><td style="padding:12px 0;border-top:1px solid ${C.line};font-size:17px;line-height:1.4;color:${C.ink};vertical-align:top;word-break:break-word">${esc(v)}</td></tr>`;
const table = (rows: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;border-bottom:1px solid ${C.line}">${rows.map(row).join('')}</table>`;
const button = (url: string, path: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 26px"><tr><td bgcolor="${C.sea}" style="border-radius:99px"><a href="${esc(url)}" style="display:inline-block;padding:16px 34px;border-radius:99px;font-size:17px;line-height:1.2;color:#ffffff;text-decoration:none">${label(path)}</a></td></tr></table>`;
const step = (n: string, t: string) => `<tr><td width="44" style="padding:0 0 14px;vertical-align:top"><div style="width:30px;height:30px;border-radius:50%;background:${C.ground};text-align:center;font-size:15px;line-height:30px;color:${C.ink}">${n}</div></td><td style="padding:3px 0 14px;font-size:17px;line-height:1.5;color:${C.ink}">${linked(t)}</td></tr>`;
const quote = (t: string) => `<div style="margin:0 0 22px;padding:16px 20px;border-radius:16px;background:${C.ground};font-size:17px;line-height:1.6;color:${C.ink};word-break:break-word">${lines(t)}</div>`;

const FACT = /^([A-Z][^:.!?]{1,28}): ([^:]{1,70})$/, STEP = /^(\d)\. (.+)$/;

/** Mail apps darken colours but not pictures. So the name is text, and the mark is a badge with nothing behind it, which looks right either way. */
export function letterhead(m: Dress, site: string): string {
  const out: string[] = [], links: string[] = [], own = (l: string) => l === site || l.startsWith(`${site}/`), title = m.title ?? m.subject;
  // What someone wrote sits between “ and ”, and may run over several paragraphs. Nothing inside it becomes a link or a button.
  const from = m.text.search(/(^|\n)“/), to = Math.max(...[...m.text.matchAll(/”(?=\n|$)/g)].map(x => x.index), -1), cut = from >= 0 && to > from;
  const words = (part: string) => {
    let held = '';
    for (const p of part.split(/\n\n+/).filter(p => p.trim())) {
      const ls = p.trim().split('\n'), steps = ls.map(l => STEP.exec(l));
      if (steps.every(Boolean)) { out.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px">${steps.map(s => step(s![1], s![2])).join('')}</table>`, held); held = ''; continue; }
      out.push(held); held = '';
      let say: string[] = [], facts: [string, string][] = [];
      const flush = () => { if (say.length) out.push(`<p style="${P}">${linked(say.join('\n'))}</p>`); if (facts.length) out.push(table(facts)); say = []; facts = []; };
      for (const l of ls) {
        const f = FACT.exec(l);
        if (own(l)) { flush(); links.push(l); held = button(l, l.slice(site.length)); }
        else if (f) { if (say.length) flush(); facts.push([f[1], f[2]]); }
        else { if (facts.length) flush(); say.push(l); }
      }
      flush();
    }
    out.push(held);
  };
  words(cut ? m.text.slice(0, from) : m.text);
  if (cut) { out.push(quote(m.text.slice(from, to + 1).trim())); words(m.text.slice(to + 1)); }
  const body = out.filter(Boolean), at = body.findIndex(x => x.startsWith('<p') && !/^<p[^>]*>(Hi|Hello)[^<]{0,40},<\/p>$/.test(x));
  if (m.facts?.length) body.splice(at + 1, 0, table(m.facts));
  const first = m.text.split('\n\n').find(p => !/^(Hi|Hello)\b.{0,40},$/.test(p)) ?? '', host = site.replace(/^https?:\/\//, '');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title><style>@media (max-width:480px){.in{padding:30px 22px 14px!important}.out{padding:14px 10px 30px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.ground};${FONT}"><div style="display:none;max-height:0;overflow:hidden">${esc(first.replace(/\s+/g, ' ').slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.ground}"><tr><td class="out" align="center" style="padding:26px 16px 40px;${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:0 0 18px"><a href="${esc(site)}" style="text-decoration:none;color:${C.ink}"><img src="${esc(site)}/brand/email-mark.png" width="52" height="52" alt="" style="display:block;border:0;width:52px;height:52px;margin:0 auto 10px"><span style="font-size:17px;line-height:1.3;letter-spacing:4px;text-transform:uppercase;color:${C.ink}">Cabo Private Stays</span></a></td></tr>
<tr><td bgcolor="${C.card}" style="border-radius:22px;overflow:hidden">${m.photo ? `<!--[if !mso]><!--><img src="${esc(m.photo)}" width="600" alt="" style="display:block;border:0;width:100%;height:auto;border-radius:22px 22px 0 0"><!--<![endif]-->` : ''}
<div class="in" style="padding:40px 44px 20px;text-align:left"><h1 style="margin:0 0 22px;font-size:25px;line-height:1.3;font-weight:400;letter-spacing:1.5px;text-transform:uppercase;color:${C.ink}">${esc(title)}</h1>
${body.join('\n')}</div></td></tr>
<tr><td align="center" style="padding:24px 20px 0;font-size:14px;line-height:1.6;color:${C.mute};word-break:break-word">${links.length ? `If the button does not open, use this link:<br><a href="${esc(links[0])}" style="color:${C.mute}">${esc(links[0])}</a><br><br>` : ''}Cabo Private Stays, Cabo San Lucas<br><a href="${esc(site)}" style="color:${C.mute}">${esc(host)}</a></td></tr></table></td></tr></table></body></html>`;
}

/** The sign-in email, which Supabase sends for us, so it is kept as a file for its settings (`supabase/templates/sign-in.html`). */
export const signInEmail = (site: string) => letterhead({ subject: 'Your sign-in link', text: `Tap the button to sign in. It works once, for the next hour.\n\n${site}/sign-in\n\nIf you did not ask for this, you can ignore it. Please do not share the link: whoever has it can sign in as you.` }, site).replaceAll(`${site}/sign-in`, '{{ .ConfirmationURL }}');
