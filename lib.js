// Small tools: safe HTML, server calls, dates, money, dialogs, forms.
import { API, HEADERS } from './config.js?v=c15f38d0ad';
export const S = { me: null, meta: null, access: null, photo: null };
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
const put = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v === false || v == null ? '' : esc(v);
export const h = (t, ...v) => new Raw(t.reduce((s, x, i) => s + put(v[i - 1]) + x)); // every value is escaped unless it is already built with h
export const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
export function paint(el, content) { el.innerHTML = put(content); for (const i of $$('[data-w]', el)) i.style.width = i.dataset.w + '%'; for (const i of $$('[data-h]', el)) i.style.height = i.dataset.h + '%'; return el; }

// ---------- server ----------
const KEY = 'cm.session'; let refreshing = null;
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* private mode: the session lasts until the tab closes */ } } };
export const hasSession = () => !!store.get();
export function keep(t) { S.access = t?.access || null; store.set(t?.refresh || null); }
const lock = fn => navigator.locks ? navigator.locks.request('cm.refresh', fn) : fn(); // two tabs must not use the same refresh token
export function renew() { return refreshing ||= lock(async () => { const refresh = store.get(); if (!refresh) return false; const r = await fetch(API + 'refresh', { method: 'POST', headers: { ...HEADERS, 'content-type': 'application/json' }, body: JSON.stringify({ refresh }) }); if (r.status === 401) { if (store.get() === refresh) keep(null); return false; } if (!r.ok) throw new Error('The server did not answer. Try again.'); keep(await r.json()); return true; }).finally(() => { refreshing = null; }); }
export async function call(path, { method = 'GET', body, blob, again } = {}) {
  let r; try { r = await fetch(API + path, { method, headers: { ...HEADERS, ...(S.access ? { authorization: 'Bearer ' + S.access } : {}), ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}) }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined }); } catch { throw new Error('No connection. Check the internet and try again.'); }
  if (r.status === 401 && !again && path !== 'signin') { if (await renew()) return call(path, { method, body, blob, again: true }); const e = new Error('Please sign in again.'); e.status = 401; throw e; }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), j, { status: r.status }); }
  return blob ? r.blob() : r.json();
}
export const get = p => call(p), post = (p, body = {}) => call(p, { method: 'POST', body }), patch = (p, body) => call(p, { method: 'PATCH', body });
export const qs = o => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v !== '' && v != null && v !== false) p.set(k, v); const s = p.toString(); return s ? '?' + s : ''; };

// ---------- words ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; export const MONTHS = MON;
export const usd = (c, short) => c == null ? 'Unknown' : (c < 0 ? '−' : '') + '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: short && c % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });
export const day = (d, full) => { if (!d) return ''; const [y, m, x] = d.slice(0, 10).split('-').map(Number); return `${MON[m - 1]}\u00a0${x}` + (full || String(y) !== today().slice(0, 4) ? `,\u00a0${y}` : ''); };
export const today = () => S.meta?.today || new Date().toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const diff = (a, b) => Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);
export const weekday = (d, o = { weekday: 'long', month: 'long', day: 'numeric' }) => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
export const clock = t => { if (!t) return ''; const [a, b] = t.split(':').map(Number); return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'AM' : 'PM'}`; };
export const stamp = iso => iso ? new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
export const plural = (n, a, b = a + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? a : b}`;
const late = n => n < 90 ? plural(n, 'day') : n < 730 ? plural(Math.floor(n / 30.44), 'month') : plural(Math.floor(n / 365.25), 'year');
export const dueText = (date, left) => left == null ? '' : left < 0 ? late(-left) + ' overdue' : left === 0 ? 'Due today' : 'Due ' + day(date);
const TONE = { success: ['Done', 'Closed', 'Completed', 'Reviewed', 'Paid', 'Current', 'Approved', 'Matched', 'Active', 'On schedule', 'Passed', 'Delivered', 'Complete', 'Final', 'Posted', 'Attached', 'Prepaid', 'Loaded', 'In service'], warning: ['Ready for review', 'Waiting', 'Pending', 'Payment pending', 'Partly paid', 'Nothing on file', 'Due soon', 'Ends soon', 'Partly matched', 'Not matched', 'Needs attention', 'Exception', 'Passed with exceptions', 'Draft', 'Ready'], danger: ['Overdue', 'Late', 'Needs correction', 'Expired', 'Failed', 'Missing', 'Out of service'] };
export const tone = s => Object.keys(TONE).find(k => TONE[k].includes(s)) || 'neutral';
export const tag = (s, t = tone(s)) => s ? h`<span class="tag ${t}">${s === 'Ready for review' ? 'Awaiting review' : s}</span>` : '';
// importance looks different from status on purpose: status has colors, importance goes from filled to plain
export const level = v => { v ||= 'Normal'; return h`<span class="lvl l${Object.keys(S.meta.levels).indexOf(v)}">${v}</span>`; };
export const lateTone = r => r.importance === 'Can wait' ? 't-neutral strong' : 't-danger strong'; // still shown as overdue, only not as an alarm
export const lateTag = (r, text) => tag(text, r.importance === 'Can wait' ? 'neutral' : 'danger');
export const topics = r => String(r.tags || '').split(', ').filter(t => S.meta.tags.includes(t)).join(' · ');
export const levelCol = ['Importance', r => h`${level(r.importance)}${topics(r) ? h`<span class="cap">${topics(r)}</span>` : ''}`];
export const levelOpts = q => h`${pickOpt('importance', 'Any importance', Object.keys(S.meta.levels), q.importance)}${pickOpt('tags', 'Any tag', S.meta.tags, q.tags)}`;
export const levelHit = (r, q) => (!q.importance || (r.importance || 'Normal') === q.importance) && (!q.tags || String(r.tags || '').split(', ').includes(q.tags));
export const byLevel = f => (a, b) => { const L = Object.keys(S.meta.levels), n = r => L.indexOf(r.importance || 'Normal'); return n(a) - n(b) || (f(a) || '9').localeCompare(f(b) || '9'); };
export const empty = (a, b = '') => h`<div class="empty"><b>${a}</b>${b}</div>`;
// cols: [label, row => value, class]; on a phone every row becomes a card. A column is left out while no row has a value, except in a table with totals
const blank = v => !put(v).replace(/<(?!input|img)[^>]*>/g, '').trim();
export const table = (all, rows, { open, foot, cls, none = 'Nothing here.' } = {}) => { const cols = foot ? all : all.filter(c => rows.some(r => !blank(c[1](r)))); return rows.length ? h`<div class="tw cards"><table><thead><tr>${cols.map(([l, , c = '']) => h`<th class="${c}">${l}</th>`)}</tr></thead><tbody>${rows.map(r => h`<tr class="${open ? 'click' : ''} ${cls?.(r) || ''}" ${open ? h`data-open="${open(r)}"` : ''}>${cols.map(([l, f, c = ''], i) => h`<td class="${c}" data-l="${l}">${i === 0 && open ? h`<button class="link" data-open="${open(r)}">${f(r)}</button>` : f(r)}</td>`)}</tr>`)}</tbody>${foot ? h`<tfoot><tr>${foot.map((v, i) => h`<td class="${cols[i][2] || ''}" data-l="${cols[i][0]}">${v}</td>`)}</tr></tfoot>` : ''}</table></div>` : empty(none); };
export const tabs = (list, on) => h`<nav class="tabs" aria-label="Views">${list.map(([to, t]) => h`<a href="${to}" ${to === on ? raw('aria-current="page"') : ''}>${t}</a>`)}</nav>`;
export const title = (t, sub, acts = '') => h`<header class="title"><div><h1>${t}</h1>${sub ? h`<p class="sub">${sub}</p>` : ''}</div><div class="acts">${acts}</div></header>`;
export const pickOpt = (name, label, opts, v = '') => h`<select data-q="${name}" aria-label="${label}"><option value="">${label}</option>${opts.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return h`<option value="${k}" ${String(k) === String(v) ? raw('selected') : ''}>${t}</option>`; })}</select>`;
export const pager = (total, q, size) => { const o = +q.offset || 0; return total > size ? h`<div class="more"><span class="cap">${o + 1} to ${Math.min(o + size, total)} of ${total}</span><span><button class="btn" data-page="${Math.max(0, o - size)}" ${o ? '' : raw('disabled')}>Back</button> <button class="btn" data-page="${o + size}" ${o + size < total ? '' : raw('disabled')}>Next</button></span></div>` : ''; };
// payment history of a unit, from dues: a month is this owner's when it is not before the day they are known to own the unit
export const monthName = m => `${MON[+m.slice(5) - 1]}\u00a0${m.slice(0, 4)}`;
export const theirs = (u, m) => !!u.since && m >= u.since.slice(0, 7);
export const tel = p => { const [n, ext] = p.split(/\s*(?:x|ext\.?)\s*(?=\d)/i); return h`<a href="tel:${n.replace(/[^\d+]/g, '')}${ext ? ',' + ext.trim() : ''}">${ext ? `${n} ext. ${ext.trim()}` : p}</a>`; }; // an extension is dialed after a pause
export const missedCell = u => { const L = u?.missed || []; if (!L.length) return ''; const mine = L.filter(x => theirs(u, x.month)), last = (mine.length ? mine : L).at(-1), old = L.length - mine.length, year = last.month >= addDays(today(), -365).slice(0, 7), who = u.since_from === 'file' ? 'an earlier owner' : 'maybe an earlier owner'; return h`${tag(monthName(last.month), year ? 'danger' : 'neutral')}<span class="cap">${mine.length ? [mine.length > 1 && mine.length + ' in all', old && `${old} more, ${who}`].filter(Boolean).join(', ') : `${old > 1 ? old + ' in all, ' : ''}${who}`}</span>`; };
export const user = id => S.meta.users.find(u => u.id === id)?.name || '';
export const can = type => !!S.meta.types[type]?.write;

// ---------- messages and dialogs ----------
let tt; export function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = bad ? 'bad' : ''; if (t.showPopover) { t.popover = 'manual'; try { t.hidePopover(); } catch { /* not open */ } t.showPopover(); } clearTimeout(tt); tt = setTimeout(() => { t.textContent = ''; try { t.hidePopover(); } catch { /* closed */ } }, bad ? 7000 : 3500); }
export function dialog(cls, content) { const d = document.createElement('dialog'); d.className = cls; paint(d, content); document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); d.showModal(); return d; }
export const head = (t, extra = '') => h`<div class="dh"><h2>${t}</h2><span>${extra}<button type="button" class="btn text x" data-close aria-label="Close">×</button></span></div>`;
export const busy = async (btn, fn) => { if (btn?.disabled) return; if (btn) btn.disabled = true; try { return await fn(); } finally { if (btn) btn.disabled = false; } };
export function confirmBox(title, text, yes = 'Continue', danger) { return new Promise(res => { const d = dialog('', h`<form method="dialog">${head(title)}<div class="db"><p>${text}</p></div><div class="df"><button class="btn text" value="">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" value="y">${yes}</button></div></form>`); d.addEventListener('close', () => res(d.returnValue === 'y')); }); }

// ---------- forms ----------
const REFS = {};
async function options(f) { // choices for a linked record
  if (f.type === 'user') return S.meta.users.map(u => [u.id, u.name]);
  const r = await get('r/' + f.to + qs({ limit: 1000, sort: ['contact', 'area', 'asset', 'account', 'notebook'].includes(f.to) ? 'name' : f.to === 'unit' ? 'unit' : '', dir: 'asc' }));
  return r.rows.filter(x => f.filter !== 'vendor' || x.role === 'Vendor' || x.role === 'Agency' || x.kind === 'Organization').map(x => [x.id, ['task', 'work_order', 'bill', 'schedule', 'meeting'].includes(f.to) ? `${x._code} · ${x._title}` : x._title]);
}
const parse = (v, d) => { try { return (typeof v === 'string' ? JSON.parse(v) : v) ?? d; } catch { return d; } };
export const J = parse;
const li = (k, x = {}) => k === 'checklist' ? h`<div class="li" data-id="${x.id || ''}"><input type="checkbox" aria-label="Done" ${x.done ? raw('checked') : ''}><input class="tx" aria-label="Item" value="${x.text || ''}"><button type="button" class="btn text x" data-del aria-label="Remove">×</button></div>` : k === 'agenda' ? h`<div class="li" data-type="${x.type || ''}" data-id="${x.id || ''}"><input class="tx" aria-label="Agenda item" value="${x.title || ''}"><button type="button" class="btn text x" data-del aria-label="Remove">×</button></div>` : h`<div class="li"><input class="tx" aria-label="Text" value="${x.text || ''}"><input class="amt" inputmode="decimal" aria-label="Amount" placeholder="0.00" value="${x.amount != null ? (x.amount / 100).toFixed(2) : ''}"><button type="button" class="btn text x" data-del aria-label="Remove">×</button></div>`;
const listKind = (n, f) => f.type === 'checklist' ? 'checklist' : n === 'agenda' ? 'agenda' : n === 'months' ? 'months' : 'lines';
export async function field(n, f, v) {
  const a = raw(`name="${n}" ${f.req ? 'required' : ''}`), lab = h`<span>${f.label}${f.req ? ' *' : ''}</span>`, hint = f.hint ? h`<span class="hint">${f.hint}</span>` : ''; let c, wide = ['long', 'html', 'checklist', 'json'].includes(f.type) || ['title', 'subject', 'recipients', 'description'].includes(n);
  if (['checklist', 'json'].includes(f.type)) { const k = listKind(n, f), L = parse(v, []);
    if (k === 'months') return h`<fieldset class="f wide" data-list="months" data-n="${n}"><legend>${f.label}, leave empty to split evenly</legend><div class="fg">${MON.map((m, i) => h`<label class="f"><span>${m}</span><input class="amt" inputmode="decimal" value="${L[i] != null ? (L[i] / 100).toFixed(2) : ''}"></label>`)}</div></fieldset>`;
    return h`<fieldset class="f wide" data-list="${k}" data-n="${n}"><legend>${f.label}</legend><div class="rows">${(L.length ? L : [{}]).map(x => li(k, x))}</div><button type="button" class="link" data-add>+ Add line</button></fieldset>`; }
  if (f.type === 'tags' && f.options) { const on = String(v || '').split(', ').filter(Boolean); return h`<fieldset class="f wide" data-tags="${n}"><legend>${f.label}</legend><div class="picks">${[...new Set([...f.options, ...on])].map(t => h`<label class="check"><input type="checkbox" value="${t}" ${on.includes(t) ? raw('checked') : ''}><span>${t}</span></label>`)}</div></fieldset>`; }
  if (n === 'importance' && f.def && S.meta.levels) return h`<fieldset class="f wide levels"><legend>${f.label}</legend>${Object.entries(S.meta.levels).map(([k, why]) => h`<label><input type="radio" name="${n}" value="${k}" ${k === (v ?? f.def) ? raw('checked') : ''}><span><b class="strong">${k}</b> <span class="cap">${why}</span></span></label>`)}</fieldset>`;
  if (f.type === 'html') return h`<div class="f wide" data-html="${n}"><span id="l-${n}">${f.label}</span><div class="rt"><div class="tools" role="toolbar" aria-label="Text style">${[['bold', 'B', 'Bold'], ['italic', 'I', 'Italic'], ['insertUnorderedList', '• List', 'List'], ['insertOrderedList', '1. List', 'Numbered list'], ['formatBlock', 'H', 'Heading'], ['createLink', 'Link', 'Link']].map(([x, t, l]) => h`<button type="button" data-cmd="${x}" aria-label="${l}">${t}</button>`)}</div><div class="ed prose" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="l-${n}">${raw(v || '')}</div></div></div>`;
  if (f.type === 'select') c = h`<select ${a}>${f.options.includes('') || f.def || f.req ? '' : h`<option value=""></option>`}${f.options.map(o => h`<option value="${o}" ${o === (v ?? f.def ?? '') ? raw('selected') : ''}>${(f.names || { board: 'Board and manager', owners: 'All owners', restricted: 'Board only', private: 'Only me' })[o] || o}</option>`)}</select>`;
  else if (f.type === 'ref' && ['txn', 'document'].includes(f.to)) c = h`<input ${a} type="number" min="1" step="1" value="${v ?? ''}" placeholder="Number after ${S.meta.types[f.to].prefix}-">`;
  else if (f.type === 'ref' || f.type === 'user') { const o = await (REFS[f.type + f.to + f.filter] ||= options(f).finally(() => setTimeout(() => delete REFS[f.type + f.to + f.filter], 5000))); c = h`<select ${a}><option value=""></option>${v && !o.some(x => x[0] === v) ? h`<option value="${v}" selected>Current choice</option>` : ''}${o.map(([i, t]) => h`<option value="${i}" ${i === v ? raw('selected') : ''}>${t}</option>`)}</select>`; }
  else if (f.type === 'bool') return h`<label class="check"><input type="checkbox" name="${n}" ${v ? raw('checked') : ''}><span>${f.label}</span></label>`;
  else if (f.type === 'long') c = h`<textarea ${a}>${v ?? ''}</textarea>`;
  else c = h`<input ${a} ${raw({ money: 'inputmode="decimal" placeholder="0.00"', int: 'type="number" step="1"', num: 'type="number" step="any"', date: 'type="date"', time: 'type="time"' }[f.type] || '')} value="${v == null ? '' : f.type === 'money' ? (v / 100).toFixed(2) : v}">`;
  return h`<label class="f ${wide ? 'wide' : ''}">${lab}${c}${hint}</label>`;
}
export const cents = s => { s = String(s).replace(/[$,\s−]/g, m => m === '−' ? '-' : ''); if (s === '') return null; if (!/^-?\d*\.?\d{0,2}$/.test(s) || !/\d/.test(s)) throw new Error('Enter an amount such as 685.00.'); return Math.round(+s * 100); };
export function read(form, fields) {
  const out = {};
  for (const [n, f] of Object.entries(fields)) {
    if (f.type === 'html') { const e = $(`[data-html="${n}"] .ed`, form); if (e) out[n] = e.innerHTML; continue; }
    if (['checklist', 'json'].includes(f.type)) { const b = $(`[data-list="${n === 'checklist' ? 'checklist' : n === 'agenda' ? 'agenda' : n === 'months' ? 'months' : 'lines'}"]`, form); if (!b) continue; const k = b.dataset.list;
      if (k === 'months') { const v = $$('.amt', b).map(i => cents(i.value)); out[n] = v.some(x => x != null) ? v.map(x => x || 0) : null; continue; }
      out[n] = $$('.li', b).map(r => { const text = $('.tx', r).value.trim(); return k === 'checklist' ? { id: r.dataset.id || Math.random().toString(36).slice(2, 10), text, done: $('input[type=checkbox]', r).checked } : k === 'agenda' ? { title: text, ...(r.dataset.type ? { type: r.dataset.type, id: +r.dataset.id } : {}) } : { text, amount: cents($('.amt', r).value) }; }).filter(x => x.text || x.title); continue; }
    if (f.type === 'tags' && f.options) { const b = $(`[data-tags="${n}"]`, form); if (b) out[n] = $$('input:checked', b).map(i => i.value).join(', ') || null; continue; }
    const e = form.elements[n]; if (!e) continue; const v = f.type === 'bool' ? (e.checked ? 1 : 0) : e.value.trim();
    out[n] = f.type === 'bool' ? v : v === '' ? null : f.type === 'money' ? cents(v) : ['int', 'num', 'ref', 'user'].includes(f.type) ? +v : v;
  }
  return out;
}
export function wire(form) { // add and remove lines, text style buttons
  form.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('add' in b.dataset) { const s = b.closest('[data-list]'), t = document.createElement('div'); paint(t, li(s.dataset.list)); $('.rows', s).append(t.firstElementChild); $('.rows', s).lastElementChild.querySelector('.tx').focus(); }
    if ('del' in b.dataset) b.closest('.li').remove();
    if (b.dataset.cmd) { $('.ed', b.closest('.rt')).focus(); if (b.dataset.cmd === 'createLink') { const u = prompt('Link address, starting with https://'); if (u && /^(https?:|mailto:)/i.test(u)) document.execCommand('createLink', false, u); } else document.execCommand(b.dataset.cmd, false, b.dataset.cmd === 'formatBlock' ? 'h3' : null); }
  });
}
// one form for everything: fields {name: {type,label,...}}, values, submit(values, close)
export async function formBox(title, fields, values, submit, { ok = 'Save', note = '', cls = '', more = [], open = false } = {}) { // more: names of fields that wait under More options
  const parts = [], rest = []; for (const [n, f] of Object.entries(fields)) (more.includes(n) ? rest : parts).push(await field(n, f, values[n]));
  const d = dialog(cls, h`<form novalidate>${head(title)}<div class="db">${note ? h`<p class="muted small">${note}</p>` : ''}<div class="fg">${parts}</div>${rest.length ? h`<details class="opts" ${open ? raw('open') : ''}><summary>More options</summary><div class="fg">${rest}</div></details>` : ''}<p class="err" role="alert" hidden></p></div><div class="df"><button type="button" class="btn text" data-close>Cancel</button><button class="btn primary">${ok}</button></div></form>`), form = $('form', d), err = $('.err', d); wire(form); let touched = false;
  form.addEventListener('input', () => { touched = true; }); d.addEventListener('cancel', e => { if (touched && !confirm('Close without saving?')) e.preventDefault(); });
  form.addEventListener('submit', e => { e.preventDefault(); busy($('.df .primary', d), async () => { err.hidden = true; try { const miss = Object.entries(fields).find(([n, f]) => f.req && form.elements[n] && !form.elements[n].value.trim()); if (miss) { form.elements[miss[0]].focus(); throw new Error(miss[1].label + ' is required.'); } await submit(read(form, fields), () => d.close()); if (d.open) d.close(); } catch (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); } }); });
  return d;
}
export function save(blob, name) { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60e3); }
