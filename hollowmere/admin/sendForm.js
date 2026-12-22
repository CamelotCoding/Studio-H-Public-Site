// Admin page › Send a gift: the form (who, gift, message), reading it into the server's target + message, and the in-game preview card.
import { esc, pickersHtml, wirePickers, describeReward, KINDS } from './picks.js';

export const LIMIT = { title: 60, text: 500, pushTitle: 50, pushBody: 150 };
const AMOUNTS = { coins: ['Coins', 1_000_000], gems: ['Moonstones', 5000], adFreeDays: ['Ad-free days', 366] };
const LANGS = {
  en: 'English', de: 'German', es: 'Spanish', fr: 'French', hi: 'Hindi', id: 'Indonesian', it: 'Italian', ja: 'Japanese', ko: 'Korean',
  pl: 'Polish', 'pt-BR': 'Portuguese (Brazil)', ru: 'Russian', th: 'Thai', tr: 'Turkish', uk: 'Ukrainian', vi: 'Vietnamese',
  'zh-Hans': 'Chinese (Simplified)', 'zh-Hant': 'Chinese (Traditional)',
};
const PLATFORMS = { ios: 'iPhone and iPad', android: 'Android' };

const options = (map, any) => `<option value="">${any}</option>${Object.entries(map).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}`;
const choice = (name, list) => `<div class="sg-choice" role="radiogroup">${list.map(([v, n], i) => `<label><input type="radio" name="${name}" value="${v}"${i ? '' : ' checked'}><span>${n}</span></label>`).join('')}</div>`;
const amount = (f) => `<label class="ad-field">${AMOUNTS[f][0]}<input data-f="${f}" type="number" min="0" max="${AMOUNTS[f][1]}" inputmode="numeric" placeholder="0"></label>`;
const number = (f, label, ph, max) => `<label class="ad-field">${label}<input data-f="${f}" type="number" min="1" max="${max}" inputmode="numeric" placeholder="${ph}"></label>`;
const counted = (f, label) => `<span class="sg-label">${label}<small data-count="${f}">0 / ${LIMIT[f]}</small></span>`;

export const formHtml = () => `
  <fieldset class="sg-form">
    <section class="sg-step"><h3>1. Who gets it?</h3>
      ${choice('sg-who', [['players', 'Certain players'], ['all', 'Everyone']])}
      <div data-show="players">
        <label class="ad-field">Friend codes<textarea data-f="codes" rows="3" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234, DEF567"></textarea>
          <small>One or many (up to 200), with spaces, commas or new lines between them.</small></label>
        <button type="button" class="ad-btn small" data-lookup>Look up</button>
        <div class="sg-found" aria-live="polite"></div>
      </div>
      <div data-show="all" hidden>
        <p class="ad-note">Goes to every player. Fill in a box below only if you want fewer.</p>
        <div class="ad-two">${number('minLevel', 'From level', 'Any', 100)}${number('maxLevel', 'To level', 'Any', 100)}</div>
        ${number('activeDays', 'Played in the last … days', 'Any time', 3650)}
        <div class="ad-two">
          <label class="ad-field">Phone type<select data-f="platform">${options(PLATFORMS, 'Any')}</select><small>Only finds players who have notifications on.</small></label>
          <label class="ad-field">Game language<select data-f="language">${options(LANGS, 'Any')}</select><small>English includes everyone who never picked a language.</small></label>
        </div>
      </div>
    </section>
    <section class="sg-step"><h3>2. The gift</h3>
      ${choice('sg-gift', [['yes', 'Add a gift'], ['no', 'No gift, message only']])}
      <div data-show="gift">
        <div class="ad-two">${amount('coins')}${amount('gems')}</div>
        <div class="ad-picks">${pickersHtml()}</div>
        ${amount('adFreeDays')}
        <p class="ad-note">Pick something, set how many, then tap Add. Tap a name to remove it.</p>
      </div>
    </section>
    <section class="sg-step"><h3>3. The message</h3>
      <p class="ad-note">Players see exactly what you type. It is not translated.</p>
      <label class="ad-field">${counted('title', 'Title')}<input data-f="title" maxlength="${LIMIT.title}" autocomplete="off" placeholder="Message from Studio H"></label>
      <label class="ad-field">${counted('text', 'Text')}<textarea data-f="text" rows="4" maxlength="${LIMIT.text}"></textarea></label>
      <p class="sg-label">How it looks in the game</p>
      <div class="sg-card"></div>
      <label class="ad-check"><input type="checkbox" data-f="push"> Also send a phone notification</label>
      <div data-show="push" hidden>
        <label class="ad-field">${counted('pushTitle', 'Notification title')}<input data-f="pushTitle" maxlength="${LIMIT.pushTitle}" autocomplete="off"></label>
        <label class="ad-field">${counted('pushBody', 'Notification text')}<textarea data-f="pushBody" rows="2" maxlength="${LIMIT.pushBody}"></textarea></label>
        <small class="ad-note">Only reaches players who allowed notifications.</small>
      </div>
    </section>
  </fieldset>`;

/** Friend codes typed in any layout: { codes (tidied, no repeats), bad (pieces that can't be a code) }. */
export function parseCodes(raw) {
  const codes = new Set();
  const bad = new Set();
  for (const piece of String(raw).split(/[\s,;]+/).filter(Boolean)) {
    const code = piece.toUpperCase().replace(/[-‐-―_.]/g, '');
    if (/^[A-HJKMNP-Z2-9]{6}$/.test(code)) codes.add(code);
    else bad.add(piece);
  }
  return { codes: [...codes], bad: [...bad] };
}

/** "Everyone" with its filters, in words. */
export function describeFilters(f) {
  const out = [];
  if (f.minLevel && f.maxLevel) out.push(`level ${f.minLevel} to ${f.maxLevel}`);
  else if (f.minLevel) out.push(`level ${f.minLevel} and up`);
  else if (f.maxLevel) out.push(`up to level ${f.maxLevel}`);
  if (f.activeDays) out.push(`played in the last ${f.activeDays} day${f.activeDays === 1 ? '' : 's'}`);
  if (f.platform) out.push(PLATFORMS[f.platform]);
  if (f.language) out.push(`plays in ${LANGS[f.language]}`);
  return out;
}

/** The "Message from Studio H" card as the game's inbox shows it. */
export function cardHtml(message) {
  const gift = describeReward(message.reward).join(', ');
  return `<div class="sg-inbox"><span class="sg-av" aria-hidden="true">✉️</span>
    <div><b>${esc(message.title || 'Message from Studio H')}</b><small>Studio H</small></div>
    <p>${message.text ? esc(message.text).replace(/\n/g, '<br>') : '<i>Your message</i>'}</p>
    ${gift ? `<p class="sg-gift">🎁 ${esc(gift)}</p>` : ''}
    <span class="sg-collect">${gift ? 'Collect' : 'Got it'}</span></div>`;
}

/** Wires the form's fields. */
export function wireForm(box, warn) {
  const field = (f) => box.querySelector(`[data-f="${f}"]`);
  const radio = (name) => box.querySelector(`[name="${name}"]:checked`).value;
  const text = (f) => field(f).value.trim();
  const num = (f, max) => Math.min(max, Math.max(0, Math.floor(Number(field(f).value) || 0)));
  const picks = wirePickers(box.querySelector('.ad-picks'), warn, { strict: true });

  const reward = () => {
    const r = picks.reward();
    for (const f of Object.keys(AMOUNTS)) if (num(f, AMOUNTS[f][1])) r[f] = num(f, AMOUNTS[f][1]);
    return r;
  };
  const filters = () => {
    const f = {};
    for (const k of ['minLevel', 'maxLevel', 'activeDays']) if (num(k, Number(field(k).max))) f[k] = num(k, Number(field(k).max));
    for (const k of ['platform', 'language']) if (field(k).value) f[k] = field(k).value;
    return f;
  };

  // an amount outside its limits is corrected where the owner can see it, never silently on send
  box.addEventListener('change', (e) => {
    const el = e.target;
    if (el.type !== 'number' || !el.dataset.f || el.value === '') return;
    const max = Number(el.max);
    if (Number(el.value) > max) warn(`The most you can enter here is ${max.toLocaleString('en-US')}.`);
    el.value = num(el.dataset.f, max) || '';
  });

  return {
    field,
    who: () => radio('sg-who'),
    filters,
    message() {
      const m = { title: text('title'), text: text('text') };
      const r = radio('sg-gift') === 'yes' ? reward() : {};
      if (Object.keys(r).length) m.reward = r;
      if (field('push').checked) m.push = { title: text('pushTitle'), body: text('pushBody') };
      return m;
    },
    /** The first thing to fix in the gift or message, or ''. */
    problem() {
      const f = filters();
      if (radio('sg-who') === 'all' && f.minLevel && f.maxLevel && f.minLevel > f.maxLevel) return 'The "From level" is higher than the "To level".';
      const m = this.message();
      if (radio('sg-gift') === 'yes') {
        const left = KINDS.find((d) => box.querySelector(`[data-pick="${d.kind}"]`).value.trim());
        if (left) return `You typed something under "${left.label}" but didn't tap Add. Add it or clear the box.`;
        if (!m.reward) return 'The gift is empty. Add something, or choose "No gift, message only".';
      }
      if (!m.text) return 'Write a message first.';
      if (m.push && !(m.push.title && m.push.body)) return 'Write a title and text for the phone notification, or turn it off.';
      return '';
    },
    /** Shows the parts that match the choices, the character counts and the preview card. */
    refresh() {
      const on = { players: radio('sg-who') === 'players', all: radio('sg-who') === 'all', gift: radio('sg-gift') === 'yes', push: field('push').checked };
      box.querySelectorAll('[data-show]').forEach((n) => { n.hidden = !on[n.dataset.show]; });
      for (const [f, max] of Object.entries(LIMIT)) box.querySelector(`[data-count="${f}"]`).textContent = `${field(f).value.length} / ${max}`;
      box.querySelector('.sg-card').innerHTML = cardHtml(this.message());
    },
    draft() {
      const fields = {};
      box.querySelectorAll('[data-f]').forEach((n) => { fields[n.dataset.f] = n.type === 'checkbox' ? n.checked : n.value; });
      return { fields, who: radio('sg-who'), gift: radio('sg-gift'), picks: picks.reward() };
    },
    /** Fills the form from a draft; an empty draft clears it. */
    load(d) {
      box.querySelectorAll('[data-f]').forEach((n) => {
        const v = (d.fields || {})[n.dataset.f];
        if (n.type === 'checkbox') n.checked = v === true;
        else n.value = v ?? '';
      });
      box.querySelectorAll('[data-pick]').forEach((n) => { n.value = ''; });
      box.querySelector(`[name="sg-who"][value="${d.who === 'all' ? 'all' : 'players'}"]`).checked = true;
      box.querySelector(`[name="sg-gift"][value="${d.gift === 'no' ? 'no' : 'yes'}"]`).checked = true;
      picks.load(d.picks || {});
    },
  };
}
