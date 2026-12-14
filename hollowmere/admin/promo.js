// Admin page › Promo codes: list, create, edit and switch codes on/off in codes_promo (same documents and rules as the in-game panel).
import { db, auth, errText } from './fb.js';
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, query, orderBy, limit,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { esc, pickersHtml, wirePickers, describeReward } from './picks.js';

// Same values as the game (src/services/promo.ts, src/game/promo.ts).
const NO_LIMIT_USES = 1_000_000_000;
const NEVER_EXPIRES = 32_503_680_000_000; // year 3000
const NEW_CODE_RE = /^[A-Z0-9][A-Z0-9-]{4,30}[A-Z0-9]$/;
const MAX = { coins: 1_000_000, gems: 5000, adFreeDays: 366 };
const cleanCode = (s) => String(s || '').toUpperCase().replace(/[\s_]+/g, '').replace(/[‐-―]/g, '-');
const fmt = (ms) => new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
const dayInput = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The "Promo codes" section. `say(text, kind)` shows a message. */
export function promoSection(root, say) {
  root.innerHTML = `
    <details class="ad-card ad-new"><summary class="ad-h">Create a code</summary>
      <form class="ad-form" novalidate>
        <label class="ad-field">Code<input class="ad-code" maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="HALLOWS2026"><small>6–32 letters, numbers and dashes.</small></label>
        <div class="ad-two">
          <label class="ad-field">Coins<input data-f="coins" type="number" min="0" max="${MAX.coins}" inputmode="numeric" placeholder="0"></label>
          <label class="ad-field">Moonstones<input data-f="gems" type="number" min="0" max="${MAX.gems}" inputmode="numeric" placeholder="0"></label>
        </div>
        <div class="ad-picks">${pickersHtml()}</div>
        <div class="ad-two">
          <label class="ad-field">Ad-free days<input data-f="adFreeDays" type="number" min="0" max="${MAX.adFreeDays}" inputmode="numeric" placeholder="0"></label>
          <label class="ad-field">Max uses<input data-f="max" type="number" min="1" inputmode="numeric" placeholder="No limit"></label>
        </div>
        <label class="ad-field">Expires (end of day)<input class="ad-date" type="date"><small>Leave empty for never.</small></label>
        <label class="ad-check"><input type="checkbox" class="ad-active" checked> Active</label>
        <div class="ad-actions"><button type="submit" class="ad-btn primary ad-save">Create code</button><button type="button" class="ad-btn ghost ad-cancel" hidden>Cancel edit</button></div>
      </form>
    </details>
    <div class="ad-row-h"><h2 class="ad-h">Codes</h2><button type="button" class="ad-btn small ghost ad-refresh">Refresh</button></div>
    <div class="ad-list"><p class="ad-note">Loading…</p></div>`;

  const q = (sel) => root.querySelector(sel);
  const form = q('.ad-form');
  const num = (f) => Math.max(0, Math.floor(Number(q(`[data-f="${f}"]`).value) || 0));
  const picks = wirePickers(q('.ad-picks'), (t) => say(t, 'warn'));
  let editing = null; // the code being edited, or null when creating
  let rows = [];

  const resetForm = () => {
    editing = null;
    form.reset();
    picks.load({});
    q('.ad-code').readOnly = false;
    q('.ad-save').textContent = 'Create code';
    q('.ad-cancel').hidden = true;
    q('.ad-new summary').textContent = 'Create a code';
  };

  const startEdit = (row) => {
    editing = row.code;
    const r = row.reward || {};
    q('.ad-code').value = row.code;
    q('.ad-code').readOnly = true;
    q('[data-f="coins"]').value = r.coins || '';
    q('[data-f="gems"]').value = r.gems || '';
    q('[data-f="adFreeDays"]').value = r.adFreeDays || '';
    q('[data-f="max"]').value = row.maxUses >= NO_LIMIT_USES ? '' : row.maxUses;
    q('.ad-date').value = row.expiresAt >= NEVER_EXPIRES ? '' : dayInput(row.expiresAt);
    q('.ad-active').checked = row.active;
    picks.load(r);
    q('.ad-save').textContent = 'Save changes';
    q('.ad-cancel').hidden = false;
    q('.ad-new summary').textContent = `Edit ${row.code}`;
    q('.ad-new').open = true;
    q('.ad-new').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const reward = () => {
    const r = picks.reward();
    const coins = Math.min(MAX.coins, num('coins'));
    const gems = Math.min(MAX.gems, num('gems'));
    const days = Math.min(MAX.adFreeDays, num('adFreeDays'));
    if (coins) r.coins = coins;
    if (gems) r.gems = gems;
    if (days) r.adFreeDays = days;
    return r;
  };

  const renderList = async () => {
    const list = q('.ad-list');
    try {
      const snap = await getDocs(query(collection(db, 'codes_promo'), orderBy('createdAt', 'desc'), limit(200)));
      rows = snap.docs.map((d) => {
        const x = d.data();
        return {
          code: d.id, reward: x.reward && typeof x.reward === 'object' ? x.reward : null,
          maxUses: Number(x.maxUses) || 0, uses: Number(x.uses) || 0, expiresAt: Number(x.expiresAt) || 0,
          active: x.active !== false, createdAt: Number(x.createdAt) || 0,
        };
      });
    } catch (e) {
      list.innerHTML = `<p class="ad-note bad">${esc(errText(e))}</p>`;
      return;
    }
    const now = Date.now();
    list.innerHTML = rows.length ? rows.map((c, i) => {
      const expired = c.expiresAt <= now;
      const usedUp = c.maxUses < NO_LIMIT_USES && c.uses >= c.maxUses;
      const status = !c.active ? 'Off' : expired ? 'Expired' : usedUp ? 'Used up' : 'Live';
      const limitTxt = c.maxUses >= NO_LIMIT_USES ? 'no limit' : c.maxUses;
      const when = c.expiresAt >= NEVER_EXPIRES ? 'Never' : `${expired ? 'Expired ' : 'Until '}${fmt(c.expiresAt)}`;
      const rewards = describeReward(c.reward);
      return `<div class="ad-card ad-code-card${status === 'Live' ? '' : ' off'}">
        <div class="ad-top"><code>${esc(c.code)}</code><span class="ad-status s-${status.replace(' ', '-').toLowerCase()}">${status}</span>
          <button type="button" class="ad-switch${c.active ? ' on' : ''}" data-toggle="${i}" role="switch" aria-checked="${c.active}" aria-label="Active"></button></div>
        <dl>
          <dt>Rewards</dt><dd>${rewards.length ? `<ul>${rewards.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '?'}</dd>
          <dt>Uses</dt><dd>${c.uses} / ${limitTxt}</dd>
          <dt>Expires</dt><dd>${esc(when)}</dd>
          ${c.createdAt ? `<dt>Created</dt><dd>${fmt(c.createdAt)}</dd>` : ''}
        </dl>
        <button type="button" class="ad-btn small ghost" data-edit="${i}">Edit</button>
      </div>`;
    }).join('') : '<p class="ad-note">No codes yet.</p>';
  };

  q('.ad-list').addEventListener('click', async (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) return startEdit(rows[Number(edit.dataset.edit)]);
    const b = e.target.closest('[data-toggle]');
    if (!b) return;
    const row = rows[Number(b.dataset.toggle)];
    b.disabled = true;
    try {
      await updateDoc(doc(db, 'codes_promo', row.code), { active: !row.active });
      say(`${row.code} switched ${row.active ? 'off' : 'on'}.`, 'good');
    } catch (err) {
      say(errText(err), 'warn');
    }
    await renderList();
  });
  q('.ad-refresh').addEventListener('click', () => renderList());
  q('.ad-cancel').addEventListener('click', resetForm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = q('.ad-save');
    const code = editing || cleanCode(q('.ad-code').value);
    if (!editing && !NEW_CODE_RE.test(code)) return say('Codes need 6–32 letters, numbers or dashes (no dash at the start or end).', 'warn');
    const r = reward();
    if (!Object.keys(r).length) return say('Pick at least one reward.', 'warn');
    const date = q('.ad-date').value;
    const expiresAt = date ? new Date(`${date}T23:59:59`).getTime() : NEVER_EXPIRES;
    if (!editing && !(expiresAt > Date.now())) return say('That expiry date is in the past.', 'warn');
    const maxUses = num('max') || NO_LIMIT_USES;
    const active = q('.ad-active').checked;
    btn.disabled = true;
    try {
      if (editing) {
        // admins may change anything except the use count (firestore.rules codes_promo update)
        await updateDoc(doc(db, 'codes_promo', code), { reward: r, maxUses, expiresAt, active });
        say(`Saved ${code}.`, 'good');
      } else {
        if ((await getDoc(doc(db, 'codes_promo', code))).exists()) throw Object.assign(new Error(`${code} already exists.`), { code: 'exists' });
        // the same document as the game's promoCodeDoc()
        await setDoc(doc(db, 'codes_promo', code), {
          reward: r, maxUses, uses: 0, expiresAt, perUser: true, active, createdAt: Date.now(), by: auth.currentUser.uid,
        });
        say(`Created ${code}.`, 'good');
      }
      resetForm();
      q('.ad-new').open = false;
      await renderList();
    } catch (err) {
      say(errText(err), 'warn');
    } finally {
      btn.disabled = false;
    }
  });

  return renderList();
}
