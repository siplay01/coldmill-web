// Shell: sign in, navigation, search, new record, notifications.
import { S, h, $, $$, paint, call, get, post, qs, keep, renew, hasSession, toast, dialog, head, busy, formBox, esc, tag, day, stamp, empty, plural, today, addDays, usd } from './lib.js?v=e8f0e2c15f';
import { PAGES, NAV, OWNER_NAV } from './pages.js?v=e8f0e2c15f';
import { openRecord, newRecord, viewFile } from './record.js?v=e8f0e2c15f';

const app = $('#app'); let turn = 0, lastPage = '';
export const go = to => { location.hash = to; };
export function route() { const [p, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); return { path: p.split('/').filter(Boolean).map(decodeURIComponent), q: Object.fromEntries(new URLSearchParams(q)) }; }
export function setQuery(ch, replace) { const { path, q } = route(), to = '#/' + path.map(encodeURIComponent).join('/') + qs({ ...q, ...ch }); history[replace ? 'replaceState' : 'pushState'](null, '', to); return render(); }

// ---------- sign in ----------
function signIn(msg) {
  document.title = 'Sign in'; for (const d of $$('dialog')) d.close();
  paint(app, h`<main class="login"><form class="panel" novalidate><div><h1>Board workspace</h1><p class="muted">Sign in to continue</p></div>${msg ? h`<p class="note info">${msg}</p>` : ''}<label class="f"><span>User name</span><input name="u" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label class="f"><span>Password</span><input name="p" type="password" autocomplete="current-password"></label><p class="err" role="alert" hidden></p><button class="btn primary">Sign in</button></form></main>`);
  const f = $('form', app); f.elements.u.focus();
  f.addEventListener('submit', e => { e.preventDefault(); busy($('button', f), async () => { const err = $('.err', f); err.hidden = true; try { const t = await post('signin', { username: f.elements.u.value, password: f.elements.p.value }); keep(t); await start(t.user, f.elements.p.value); } catch (x) { err.textContent = x.message; err.hidden = false; f.elements.p.value = ''; } }); });
}
export function newPassword(first, current) {
  const box = h`<form class="${first ? 'panel' : ''}" novalidate>${first ? h`<div><h1>Set a new password</h1><p class="muted">Your first password works only once.</p></div>` : ''}<input class="sr" tabindex="-1" aria-hidden="true" autocomplete="username" value="${S.me?.username || ''}" readonly>${current ? '' : h`<label class="f"><span>Current password</span><input name="c" type="password" autocomplete="current-password"></label>`}<label class="f"><span>New password</span><input name="n" type="password" autocomplete="new-password"><span class="hint">At least 12 characters. A few unrelated words work well.</span></label><label class="f"><span>New password again</span><input name="r" type="password" autocomplete="new-password"></label><p class="err" role="alert" hidden></p><button class="btn primary">Save password</button></form>`;
  const bind = (el, done) => { const f = $('form', el); f.addEventListener('submit', e => { e.preventDefault(); busy($('.primary', f), async () => { const err = $('.err', f), v = k => f.elements[k]?.value; err.hidden = true; try { if (v('n') !== v('r')) throw new Error('The two new passwords are different.'); const t = await post('password', { current: current || v('c'), next: v('n') }); keep(t); toast('Password changed'); done(t.user); } catch (x) { if (x.status === 401) return signIn(x.message); err.textContent = x.message; err.hidden = false; } }); }); };
  if (first) { document.title = 'New password'; paint(app, h`<main class="login">${box}</main>`); bind(app, u => start(u)); $('input:not(.sr)', app).focus(); }
  else { const d = dialog('', h`<div class="dl">${head('Change password')}<div class="db">${box}</div></div>`); bind(d, () => d.close()); }
}
export async function signOut() { try { await post('signout'); } catch { /* already ended */ } keep(null); S.meta = S.me = null; if (S.photo) URL.revokeObjectURL(S.photo); S.photo = null; history.replaceState(null, '', '#/'); signIn(); }

// ---------- shell ----------
async function start(u, pw) {
  S.me = u; if (u.must_change) return newPassword(true, pw);
  S.meta = await get('meta'); S.me = S.meta.user; document.body.classList.toggle('is-sample', !!S.meta.sample); shell(); await render();
  if (!S.photo) call('photo', { blob: true }).then(b => { S.photo = URL.createObjectURL(b); for (const i of $$('img.photo')) i.src = S.photo; }).catch(() => {});
}
const nav = () => S.me.role === 'owner' ? OWNER_NAV : NAV, ROLE = { admin: 'Admin', board: 'Board', manager: 'Manager', owner: 'Owner' };
function shell() {
  const own = S.me.role === 'owner', bar = own ? nav().slice(0, 3) : nav().filter(n => ['home', 'work', 'money'].includes(n[0]));
  paint(app, h`<a class="sr" href="#main">Skip to content</a><div class="shell"><aside class="rail"><a class="brand" href="#/home"><span class="logo">CM</span><span><b>${S.meta.property.name}</b><small>${own ? 'Owner access' : 'Board workspace'}</small></span></a><nav aria-label="Main">${nav().map(([k, t]) => h`<a href="#/${k}" data-nav="${k}">${t}</a>`)}</nav><button class="who" data-do="me">${S.meta.sample ? 'Demo workspace · ' : S.me.name + ' · '}${ROLE[S.me.role]}</button></aside><div><header class="top"><span class="m-brand">${S.meta.property.name}</span><div class="crumbs" id="crumbs"></div><span class="tag sample">Demo</span>${own ? '' : h`<button class="btn hide-s" data-do="inbox" id="bell">Inbox</button>`}<button class="btn search" data-do="search"><span class="hide-s">Search records</span><span class="only-s">Search</span></button>${own ? '' : h`<button class="btn primary" data-do="new">+ New</button>`}</header><main id="main" tabindex="-1"></main></div></div><nav class="bar" aria-label="Main, phone">${bar.map(([k, t]) => h`<a href="#/${k}" data-nav="${k}">${t}</a>`)}<button data-do="more">More</button></nav>`);
  bell();
}
export async function bell() { if (S.me.role === 'owner') return; try { const n = (await get('notifications')).unread, b = $('#bell'); if (b) b.textContent = n ? `Inbox · ${n > 99 ? '99+' : n}` : 'Inbox'; S.unread = n; } catch { /* shown on the next page */ } }
export const crumbs = (...c) => { const el = $('#crumbs'); if (el) paint(el, c.map((x, i) => h`${i ? ' / ' : ''}${Array.isArray(x) ? h`<a href="${x[1]}">${x[0]}</a>` : x}`)); document.title = [c.map(x => Array.isArray(x) ? x[0] : x).at(-1), 'Workspace'].join(' · '); };
export async function render() {
  if (!S.meta) return; const me = ++turn, r = route(), name = r.path[0] || 'home', allowed = nav().some(n => n[0] === name), page = allowed && PAGES[name], main = $('#main'), key = r.path.join('/'), y = scrollY;
  for (const a of $$('[data-nav]')) a.dataset.nav === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (key !== lastPage) paint(main, h`<p class="muted">Loading</p>`);
  try {
    if (!page) { crumbs('Not found'); paint(main, empty('This page does not exist.', h`<a href="#/home">Go to Home</a>`)); return; }
    const out = await page(r); if (me !== turn) return; paint(main, out.html ?? out); out.after?.(main); main.dataset.route = decodeURIComponent(location.hash.slice(2)); const on = $('.tabs [aria-current]', main), bar = on?.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 40; for (const i of $$('img.photo', main)) if (S.photo) i.src = S.photo; else i.removeAttribute('src');
    if (key !== lastPage) { scrollTo(0, 0); if (lastPage) main.focus({ preventScroll: true }); } else scrollTo(0, y); lastPage = key;
  } catch (e) { if (me !== turn) return; if (e.status === 401) { keep(null); S.meta = null; return signIn(e.message); } if (e.must_change) return newPassword(true); crumbs('Error'); paint(main, h`<div class="panel">${empty(e.status === 404 ? 'This record does not exist or you do not have access.' : e.status === 403 ? 'You do not have access to this page.' : 'This page did not load.', h`${e.status ? '' : e.message + ' '}<button class="link" data-do="retry">Try again</button>`)}</div>`); if (!e.status) console.error(e.message); }
  const o = r.q.open?.match(/^([a-z_]+):(\d+)$/); if (o) openRecord(o[1], +o[2]);
}
export const refresh = async () => { await render(); bell(); };

// ---------- search, new, inbox, profile ----------
export function searchBox(title = 'Search records', pick) { // pick(result) for linking; otherwise opens the record
  const d = dialog('', h`<div class="dl">${head(title)}<div class="db"><input type="search" aria-label="Search" placeholder="Name, number such as BILL-12, words from a file"><div class="res" role="list"></div></div></div>`), i = $('input', d), res = $('.res', d); let t, n = 0;
  i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { const q = i.value.trim(), me = ++n; if (q.length < 2) return paint(res, ''); try { const r = await get('search' + qs({ q })); if (me !== n) return; paint(res, r.length ? r.map((x, k) => h`<button data-i="${k}" role="listitem"><span><b class="strong">${x.title}</b><span class="cap"> ${x.code}</span>${x.snippet ? h`<span class="cap"> · ${x.snippet}</span>` : ''}</span><span class="cap">${x.label}${x.amount ? ' · ' + usd(x.amount) : x.date ? ' · ' + day(x.date) : ''}</span></button>`) : empty('Nothing found.', 'Try fewer words.')); res.onclick = async e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = r[b.dataset.i]; if (pick) { try { await pick(x); d.close(); } catch (y) { toast(y.message, 1); } } else { d.close(); openRecord(x.type, x.id); } }; } catch (x) { paint(res, empty(x.message)); } }, 200); });
}
export function newMenu(link, only) {
  const T = (only || ['task', 'work_order', 'note', 'event', 'bill', 'file', 'contact', 'meeting', 'decision', 'draft', 'request', 'quote', 'policy', 'schedule']).filter(t => t === 'file' ? S.meta.types.document.write : S.meta.types[t] && !S.meta.types[t].nocreate);
  const d = dialog('', h`<div class="dl">${head('New')}<div class="db"><div class="res">${T.map(t => h`<button data-t="${t}"><b class="strong">${t === 'file' ? 'File upload' : S.meta.types[t].label}</b></button>`)}</div></div></div>`);
  d.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; d.close(); newRecord(b.dataset.t, {}, link); });
}
async function inbox() {
  const d = dialog('drawer', h`<div class="dl">${head('Notifications')}<div class="db"><p class="muted">Loading</p></div></div>`), b = $('.db', d); let all = false;
  const draw = async () => { const { rows } = await get('notifications' + qs({ all: all ? 1 : '' })), late = S.me.role === 'admin' && S.meta.last_tick && Date.now() - S.meta.last_tick > 36e5 && !S.meta.sample;
    paint(b, h`<div class="tabs"><a href="#" data-v="0" ${all ? '' : h`aria-current="true"`}>To read</a><a href="#" data-v="1" ${all ? h`aria-current="true"` : ''}>All</a></div>${late ? h`<p class="note danger">Reminders last ran ${stamp(S.meta.last_tick)}. Check Settings.</p>` : ''}${rows.length ? h`<ul class="rel">${rows.map(n => h`<li><span class="w"><button class="link" data-n="${n.id}" data-a="open" data-r="${n.type}:${n.record_id}">${n.title}</button><span class="cap"> ${n.reason} · ${stamp(n.at)}${n.read_at ? '' : ' · new'}${n.snoozed_until && n.snoozed_until > new Date().toISOString() ? ' · until ' + day(n.snoozed_until) : ''}</span></span>${n.done_at ? tag('Done') : h`<span><button class="btn text" data-n="${n.id}" data-a="snooze">Later</button><button class="btn text" data-n="${n.id}" data-a="done">Done</button></span>`}</li>`)}</ul>` : empty('Nothing new.')}${rows.some(n => !n.read_at) ? h`<button class="btn" data-a="all">Mark all as read</button>` : ''}`); bell(); };
  d.addEventListener('click', async e => { const v = e.target.closest('[data-v]'), x = e.target.closest('[data-a]'); try { if (v) { e.preventDefault(); all = v.dataset.v === '1'; await draw(); } if (!x) return; const { a, n, r } = x.dataset; if (a === 'all') await post('notifications/read-all'); if (a === 'done') await post('notifications/' + n, { action: 'done' }); if (a === 'open') { await post('notifications/' + n, { action: 'read' }); d.close(); bell(); const [t, i] = r.split(':'); return openRecord(t, +i); } if (a === 'snooze') return formBox('Remind me later', { until: { type: 'date', label: 'Show again on', req: 1, hint: 'The due date of the record does not change.' } }, { until: addDays(today(), 1) }, async f => { await post('notifications/' + n, { action: 'snooze', until: f.until }); await draw(); }); await draw(); } catch (y) { toast(y.message, 1); } });
  try { await draw(); } catch (y) { paint(b, empty(y.message)); }
}
export function setTheme(t) { try { t ? localStorage.setItem('cm.theme', t) : localStorage.removeItem('cm.theme'); } catch { /* not kept */ } theme(); }
export function theme() { let t = null; try { t = localStorage.getItem('cm.theme'); } catch { /* default */ } document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : t || 'light'; return t || 'light'; }
function me() {
  const d = dialog('', h`<div class="dl">${head(S.me.name)}<div class="db"><p class="muted">${ROLE[S.me.role]}${S.me.board_title ? ' · ' + S.me.board_title : ''} · user name ${S.me.username}</p><label class="f"><span>Colors</span><select id="th">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Same as the device']].map(([v, t]) => h`<option value="${v}">${t}</option>`)}</select></label><button class="btn" data-m="pw">Change password</button><button class="btn danger" data-m="out">Sign out</button></div></div>`); $('#th', d).value = theme(); $('#th', d).onchange = e => setTheme(e.target.value);
  d.addEventListener('click', e => { const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return; d.close(); m === 'pw' ? newPassword() : signOut(); });
}
function more() { const skip = S.me.role === 'owner' ? nav().slice(0, 3).map(n => n[0]) : ['home', 'work', 'money']; const d = dialog('', h`<div class="dl">${head('More')}<div class="db"><div class="res">${nav().filter(n => !skip.includes(n[0])).map(([k, t]) => h`<button data-g="${k}"><b class="strong">${t}</b></button>`)}${S.me.role === 'owner' ? '' : h`<button data-g="!inbox"><b class="strong">Notifications${S.unread ? ' · ' + S.unread : ''}</b></button>`}<button data-g="!me"><b class="strong">${S.me.name}: password and sign out</b></button></div></div></div>`); d.addEventListener('click', e => { const g = e.target.closest('[data-g]')?.dataset.g; if (!g) return; d.close(); g === '!inbox' ? inbox() : g === '!me' ? me() : go('#/' + g); }); }

const DO = { search: () => searchBox(), new: () => newMenu(), inbox, me, more, retry: () => render() };
document.addEventListener('click', e => {
  const d = e.target.closest('[data-do]'); if (d) return DO[d.dataset.do](d);
  const o = e.target.closest('[data-open]'); if (o && !(o.tagName === 'TR' && e.target.closest('a,button,input,select'))) { e.preventDefault(); const [t, i] = o.dataset.open.split(':'); return openRecord(t, +i); }
  const n = e.target.closest('[data-new]'); if (n) return newRecord(n.dataset.new, JSON.parse(n.dataset.set || '{}'));
  const f = e.target.closest('[data-file]'); if (f) return viewFile(+f.dataset.file, f.dataset.name);
});
document.addEventListener('keydown', e => { if (e.key === '/' && S.meta && !e.target.closest('input,textarea,select,[contenteditable],dialog')) { e.preventDefault(); searchBox(); } });
// filters: every field with data-q writes itself into the address, so a filtered list can be shared and survives a reload
let typing; const filter = (e, wait) => { const f = e.target.closest?.('main [data-q]'); if (!f) return; clearTimeout(typing); typing = setTimeout(() => { const at = f.selectionStart, n = f.dataset.q; setQuery({ [n]: f.type === 'checkbox' ? (f.checked ? 1 : '') : f.value.trim(), offset: '' }, true).then(() => { const x = $(`main [data-q="${n}"]`); if (x && x !== document.activeElement) { x.focus(); try { x.setSelectionRange(at, at); } catch { /* not a text field */ } } }); }, wait); };
document.addEventListener('input', e => e.target.matches?.('input:not([type=checkbox]):not([type=date])[data-q]') && filter(e, 350)); document.addEventListener('change', e => e.target.matches?.('select[data-q],input[type=checkbox][data-q],input[type=date][data-q]') && filter(e, 0));
document.addEventListener('click', e => { const b = e.target.closest('main [data-page]'); if (b) setQuery({ offset: +b.dataset.page || '' }).then(() => scrollTo(0, 0)); });
addEventListener('hashchange', () => { if (!S.meta) return; for (const d of $$('dialog.drawer')) d.close(); render(); });
addEventListener('storage', e => { if (e.key === 'cm.session' && !e.newValue && S.me) { S.access = S.meta = S.me = null; signIn('You signed out in another tab.'); } });
theme(); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
if (self !== top) document.body.textContent = 'This page cannot be shown inside another site.';
else (async () => { if (!hasSession()) return signIn(); try { if (!await renew()) return signIn('Your session ended. Please sign in again.'); S.meta = await get('meta').catch(e => { if (e.must_change) return null; throw e; }); if (!S.meta) return newPassword(true); await start(S.meta.user); } catch (e) { paint(app, h`<main class="login"><div>${empty('The workspace did not open.', h`${e.message} <button class="link" id="again">Try again</button>`)}</div></main>`); $('#again').onclick = () => location.reload(); } })();
