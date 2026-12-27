// Admin page › Reported farm names: the paged report queue with Approve / Hide name (the same reads and writes as the in-game panel, src/services/social/moderation.ts).
import { db, auth, errText } from './fb.js';
import {
  collection, doc, getDoc, getDocs, setDoc, writeBatch, query, where, orderBy, limit,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { esc } from './picks.js';

const PAGE = 100;

/** Report reason ids (the game's report choices) and their names here. */
const REASONS = new Map([
  ['name', 'Rude or unkind farm name'],
  ['private', 'Name shares private information'],
  ['pretend', 'Pretending to be someone else'],
  ['bother', "Won't leave me alone"],
  ['cheat', 'Unfair play'],
  ['farm', 'Unkind farm (older versions)'],
  ['other', 'Something else'],
]);

/** Reason names, most reported first, with how many of each when they differ; `reasons` maps id to count. */
const reasonText = (reasons) => [...reasons].sort((a, b) => b[1] - a[1])
  .map(([id, n]) => (REASONS.get(id) || String(id ?? '')) + (reasons.size > 1 ? ` (${n})` : '')).join(', ');

const ago = (ms) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};

/** One page of reports grouped by target, newest first; `before` is the previous page's cursor. */
async function listReports(before) {
  const cons = [...(before === undefined ? [] : [where('at', '<', before)]), orderBy('at', 'desc'), limit(PAGE)];
  const reps = (await getDocs(query(collection(db, 'reports'), ...cons))).docs.map((d) => d.data());
  const by = new Map();
  for (const r of reps) {
    const g = by.get(r.target) || { target: r.target, name: r.name, count: 0, reasons: new Map(), at: r.at, status: '' };
    g.count++;
    g.reasons.set(r.reason, (g.reasons.get(r.reason) || 0) + 1);
    by.set(r.target, g);
  }
  const groups = [...by.values()];
  await Promise.all(groups.map(async (g) => {
    const p = await getDoc(doc(db, 'profiles', g.target)).catch(() => null);
    if (p && p.exists() && p.data().name) g.name = p.data().name;
    const m = await getDoc(doc(db, 'moderation', g.target)).catch(() => null);
    const md = m && m.exists() ? m.data() : null;
    g.status = md && md.name === g.name ? md.status : 'pending';
  }));
  return { groups, next: reps.length === PAGE ? reps[reps.length - 1].at : null };
}

function merge(into, more) {
  const by = new Map(into.map((g) => [g.target, { ...g, reasons: new Map(g.reasons) }]));
  for (const g of more) {
    const cur = by.get(g.target);
    if (!cur) { by.set(g.target, { ...g, reasons: new Map(g.reasons) }); continue; }
    cur.count += g.count;
    for (const [r, n] of g.reasons) cur.reasons.set(r, (cur.reasons.get(r) || 0) + n);
  }
  return [...by.values()];
}

/** Approve the name (shown again) or hide it, then clear its reports and flags. */
async function moderate(target, status, name) {
  await setDoc(doc(db, 'moderation', target), { status, name: String(name).slice(0, 24), at: Date.now(), by: auth.currentUser.uid });
  const reps = await getDocs(query(collection(db, 'reports'), where('target', '==', target)));
  const flags = await getDocs(collection(db, 'flags', target, 'from'));
  const refs = [...reps.docs, ...flags.docs].map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
  return status === 'ok' ? 'Name approved.' : 'Name hidden.';
}

/** The "Reported farm names" section. `say(text, kind)` shows a message. */
export function reportsSection(root, say) {
  let groups = [];
  let next = null;

  const render = async (more = false) => {
    let page;
    try {
      page = await listReports(more ? next ?? undefined : undefined);
    } catch (e) {
      root.innerHTML = `<h2 class="ad-h">Reported farm names</h2><p class="ad-note bad">${esc(errText(e))}</p>`;
      return;
    }
    groups = more ? merge(groups, page.groups) : page.groups;
    next = page.next;
    root.innerHTML = `<div class="ad-row-h"><h2 class="ad-h">Reported farm names</h2><button type="button" class="ad-btn small ghost" data-reload>Refresh</button></div>
      ${groups.length ? groups.map((g, i) => `
      <div class="ad-card ad-report"><div class="ad-count">${g.count}</div>
        <div class="ad-who"><b>${esc(g.name || '(no name)')}</b><small>${esc(reasonText(g.reasons))} · ${ago(g.at)} · ${esc(g.status)}</small><small class="ad-uid">${esc(g.target)}</small></div>
        <div class="ad-btns"><button type="button" class="ad-btn small primary" data-ok="${i}">Approve</button><button type="button" class="ad-btn small ghost" data-hide="${i}">Hide name</button></div>
      </div>`).join('') : '<p class="ad-note">No reports waiting.</p>'}
      ${next !== null ? '<button type="button" class="ad-btn ghost" data-more>Load more reports</button>' : ''}`;
  };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-reload]')) return render();
    if (b.matches('[data-more]')) { b.disabled = true; return render(true); }
    const i = b.dataset.ok ?? b.dataset.hide;
    if (i === undefined) return;
    const g = groups[Number(i)];
    b.disabled = true;
    try {
      say(await moderate(g.target, b.dataset.ok !== undefined ? 'ok' : 'hidden', g.name || ''), 'good');
    } catch (err) {
      say(errText(err), 'warn');
    }
    await render();
  });

  return render();
}
