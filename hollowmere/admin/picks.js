// Admin page: reward pickers (store products, basket items, decorations, house items, wardrobe, looks) built from catalog.json.
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Same limits as the game (src/game/promo.ts MAX); counted kinds keep id -> count.
export const KINDS = [
  { kind: 'products', label: 'Store product', hint: 'crates, bundles, sets, passes, Coven…', counted: false },
  { kind: 'items', label: 'Basket item', hint: 'crops, goods, materials…', counted: true, max: 999 },
  { kind: 'decor', label: 'Decoration', counted: true, max: 50 },
  { kind: 'house', label: 'House item', counted: true, max: 50 },
  { kind: 'wear', label: 'Wardrobe piece', counted: false },
  { kind: 'looks', label: 'Farm look', hint: 'themes, photo frames, stickers', counted: false },
];

let catalog = null;
/** catalog.json as { kind: Map(id -> name) }. */
export async function loadCatalog() {
  if (catalog) return catalog;
  const raw = await (await fetch('/hollowmere/admin/catalog.json', { cache: 'no-cache' })).json();
  catalog = Object.fromEntries(Object.entries(raw).map(([k, list]) => [k, new Map(list)]));
  return catalog;
}

const known = (kind, id) => Boolean(catalog && catalog[kind] && catalog[kind].has(id));
export const nameOf = (kind, id) => (catalog && catalog[kind] && catalog[kind].get(id)) || id;

/** Picker rows' HTML plus a chips box; datalists are shared by every form on the page. */
export function pickersHtml() {
  return KINDS.map((d) => `
    <label class="ad-field">${d.label}${d.hint ? ` <small>(${d.hint})</small>` : ''}
      <span class="ad-pick"><input data-pick="${d.kind}" list="ad-${d.kind}-list" placeholder="Search or type an id">${d.counted ? `<input class="ad-n" data-pick-n="${d.kind}" type="number" min="1" max="${d.max}" value="1" aria-label="How many">` : ''}<button type="button" class="ad-btn small" data-add="${d.kind}">Add</button></span>
    </label>`).join('') + '<div class="ad-chips"></div>';
}

/** The datalists (once per page). */
export function datalistsHtml() {
  return KINDS.map((d) => `<datalist id="ad-${d.kind}-list">${[...catalog[d.kind]].map(([id, name]) => `<option value="${esc(name)} · ${esc(id)}"></option>`).join('')}</datalist>`).join('');
}

/** Wires the pickers in `box`; returns { reward(), load(reward) }. `warn(text)` shows a message; `strict` refuses ids that are not in the catalog. */
export function wirePickers(box, warn, { strict = false } = {}) {
  const picks = Object.fromEntries(KINDS.map((d) => [d.kind, {}]));
  const chips = box.querySelector('.ad-chips');

  const show = () => {
    chips.innerHTML = KINDS.flatMap((d) => Object.entries(picks[d.kind]).map(([id, n]) => {
      const ok = known(d.kind, id);
      return `<button type="button" class="ad-chip${ok ? '' : ' unknown'}" data-rm="${d.kind}" data-id="${esc(id)}" title="${esc(id)}">${esc(nameOf(d.kind, id))}${d.counted ? ` ×${n}` : ''}${ok ? '' : ' (not in catalog)'} ✕</button>`;
    })).join('');
  };
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    delete picks[b.dataset.rm][b.dataset.id];
    show();
  });

  for (const d of KINDS) {
    box.querySelector(`[data-add="${d.kind}"]`).addEventListener('click', () => {
      const input = box.querySelector(`[data-pick="${d.kind}"]`);
      const id = input.value.split(' · ').pop().trim();
      if (!/^[A-Za-z0-9_:.-]{1,64}$/.test(id)) return warn('Pick from the list or type an id.');
      if (strict && !known(d.kind, id)) return warn(`"${id}" is not in the list. Pick one of the suggestions.`);
      if (!known(d.kind, id) && !confirm(`"${id}" is not in the catalog, so the game may ignore it. Add it anyway?`)) return;
      const n = d.counted ? Math.min(d.max, Math.max(1, Math.floor(Number(box.querySelector(`[data-pick-n="${d.kind}"]`).value) || 1))) : 1;
      picks[d.kind][id] = d.counted ? Math.min(d.max, (picks[d.kind][id] || 0) + n) : 1;
      input.value = '';
      show();
    });
  }

  return {
    /** The reward in the game's PromoReward shape (the first product goes in `product`, which older app versions read). */
    reward() {
      const r = {};
      const ids = (k) => Object.keys(picks[k]);
      if (ids('items').length) r.items = { ...picks.items };
      if (ids('decor').length) r.decor = { ...picks.decor };
      if (ids('house').length) r.house = { ...picks.house };
      if (ids('wear').length) r.cosmetics = ids('wear');
      if (ids('looks').length) r.looks = ids('looks');
      const [first, ...more] = ids('products');
      if (first) r.product = first;
      if (more.length) r.products = more;
      return r;
    },
    load(r) {
      for (const d of KINDS) picks[d.kind] = {};
      Object.assign(picks.items, r.items || {});
      Object.assign(picks.decor, r.decor || {});
      Object.assign(picks.house, r.house || {});
      for (const id of r.cosmetics || []) picks.wear[id] = 1;
      for (const id of r.looks || []) picks.looks[id] = 1;
      for (const id of [...(r.product ? [r.product] : []), ...(r.products || [])]) picks.products[id] = 1;
      show();
    },
  };
}

/** Short lines describing a reward (like the game's describeReward). */
export function describeReward(r) {
  if (!r || typeof r !== 'object') return [];
  const out = [];
  if (r.coins) out.push(`${Number(r.coins).toLocaleString('en-US')} coins`);
  if (r.gems) out.push(`${Number(r.gems).toLocaleString('en-US')} moonstones`);
  for (const [id, n] of Object.entries(r.items || {})) out.push(`${nameOf('items', id)} ×${n}`);
  for (const id of r.cosmetics || []) out.push(nameOf('wear', id));
  for (const [id, n] of Object.entries(r.decor || {})) out.push(`${nameOf('decor', id)} ×${n}`);
  for (const [id, n] of Object.entries(r.house || {})) out.push(`${nameOf('house', id)} ×${n}`);
  for (const id of r.looks || []) out.push(nameOf('looks', id));
  for (const id of [...(r.product ? [r.product] : []), ...(r.products || [])]) out.push(nameOf('products', id));
  if (r.adFreeDays) out.push(`${r.adFreeDays} ad-free day${r.adFreeDays === 1 ? '' : 's'}`);
  return out;
}
