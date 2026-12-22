// Admin page › Send a gift: looking up friend codes and the list of players found.
import { esc } from './picks.js';
import { giftCall } from './sendApi.js';
import { parseCodes } from './sendForm.js';

const MAX_CODES = 200;
export const farmLabel = (p) => p.farmName || '(no farm name)';

function rowHtml(p) {
  if (!p.found) return `<li class="missing"><div><b>Not found</b><small>No farm has the code ${esc(p.code)}</small></div><button type="button" class="ad-btn small ghost" data-drop="${esc(p.code)}">Remove</button></li>`;
  const notes = [
    esc(p.code),
    p.level ? `Level ${esc(p.level)}` : 'Level unknown',
    ...(p.child ? ["child account: won't get store products or ad-free days"] : []),
    ...(p.canReceive === false ? ['old game version: gets it after updating'] : []),
  ];
  return `<li><div><b>${esc(farmLabel(p))}</b><small>${notes.join(' · ')}</small></div><button type="button" class="ad-btn small ghost" data-drop="${esc(p.code)}" aria-label="Remove ${esc(farmLabel(p))}">Remove</button></li>`;
}

/** Wires Look up. players() is null until the codes in the box have been looked up; `changed` runs after every new result. */
export function wireWho(box, say, changed) {
  const input = box.querySelector('[data-f="codes"]');
  const btn = box.querySelector('[data-lookup]');
  const list = box.querySelector('.sg-found');
  let key = null; // the codes the list below belongs to
  let players = [];
  const keyNow = () => parseCodes(input.value).codes.join(',');

  const show = () => {
    const found = players.filter((p) => p.found).length;
    list.innerHTML = key ? `<p class="ad-note"><b>${found}</b> of ${players.length} found</p><ul>${players.map(rowHtml).join('')}</ul>` : '';
  };

  btn.addEventListener('click', async () => {
    const { codes, bad } = parseCodes(input.value);
    if (bad.length) return say(`Not a friend code: ${bad.slice(0, 3).join(', ')}. Codes have 6 letters and numbers.`, 'warn');
    if (!codes.length) return say('Type or paste at least one friend code.', 'warn');
    if (codes.length > MAX_CODES) return say(`That's ${codes.length} codes. The most at one time is ${MAX_CODES}.`, 'warn');
    btn.disabled = true;
    btn.textContent = 'Looking up…';
    try {
      const reply = await giftCall('lookup', { friendCodes: codes });
      const by = new Map((reply.players || []).map((p) => [p.code, p]));
      players = codes.map((code) => by.get(code) || { code, found: false });
      key = codes.join(',');
      show();
      changed();
    } catch (e) {
      say(e.message, 'warn');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Look up';
    }
  });

  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-drop]');
    if (!b) return;
    players = players.filter((p) => p.code !== b.dataset.drop);
    input.value = players.map((p) => p.code).join(', ');
    key = keyNow();
    show();
    changed();
  });

  return {
    /** Hides an old result as soon as the codes are edited. */
    refresh() {
      if (key === null || key === keyNow()) return;
      key = null;
      players = [];
      show();
    },
    players: () => (key && key === keyNow() ? players : null),
  };
}
