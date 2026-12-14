// Redeem page: checks the gift code and friend code, sends them to the redeem function and shows the result.

// The redeem Cloud Function (Firebase project hollowmere-camelot, region us-central1). Set the final URL here.
const REDEEM_URL = 'https://us-central1-hollowmere-camelot.cloudfunctions.net/promoRedeem';

// Same rules as the game: codes are 3-32 of A-Z, 0-9 and dashes; friend codes are 6 characters
// from an alphabet without lookalikes (no 0/O, 1/I/L).
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$/;
const FRIEND_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

// Page text lives in i18n/<code>.json (flat keys); English fills any missing key.
const LANGS = ['en', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pl', 'pt-BR', 'ru', 'th', 'tr', 'uk', 'vi', 'zh-Hans', 'zh-Hant'];
let EN = {};
let TEXT = {};
const tr = (key) => TEXT[key] ?? EN[key] ?? key;

/** ?lang=<code>, else the browser's preferred languages matched to ours, else English. */
function pickLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked && LANGS.includes(asked)) return asked;
  for (const raw of navigator.languages || [navigator.language || '']) {
    const tag = String(raw).toLowerCase();
    if (tag.startsWith('zh')) return /hant|tw|hk|mo/.test(tag) ? 'zh-Hant' : 'zh-Hans';
    if (tag.startsWith('pt')) return 'pt-BR';
    const base = tag.split('-')[0];
    const hit = LANGS.find((l) => l.toLowerCase() === base);
    if (hit) return hit;
  }
  return 'en';
}

const loadJson = async (code) => {
  try {
    const res = await fetch(`/hollowmere/redeem/i18n/${code}.json`);
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
};

async function applyLang() {
  const lang = pickLang();
  EN = await loadJson('en');
  TEXT = lang === 'en' ? EN : await loadJson(lang);
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((n) => { if (tr(n.dataset.i18n) !== n.dataset.i18n) n.textContent = tr(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-content]').forEach((n) => n.setAttribute('content', tr(n.dataset.i18nContent)));
  const pick = document.getElementById('rd-lang');
  pick.value = lang;
  pick.addEventListener('change', () => {
    const u = new URL(location.href);
    u.searchParams.set('lang', pick.value);
    location.href = u.toString();
  });
}
applyLang();


const ERRORS = ['bad_code', 'expired', 'used_up', 'already_redeemed', 'farm_not_found', 'not_for_child', 'too_many_tries', 'server_error'];

const form = document.getElementById('rd-form');
const codeIn = document.getElementById('rd-code');
const friendIn = document.getElementById('rd-friend');
const btn = document.getElementById('rd-send');
const msg = document.getElementById('rd-msg');

const cleanCode = (s) => String(s || '').toUpperCase().replace(/[\s_]+/g, '').replace(/[‐-―]/g, '-');
const cleanFriend = (s) => String(s || '').toUpperCase().replace(/[\s\-_.]/g, '');

function show(key, good) {
  msg.textContent = tr(`msg_${key}`);
  msg.className = `rd-msg ${good ? 'good' : 'bad'}`;
  msg.hidden = false;
}

function mark(input, bad) {
  if (bad) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

[codeIn, friendIn].forEach((i) => i.addEventListener('input', () => { mark(i, false); msg.hidden = true; }));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (btn.disabled) return;
  const code = cleanCode(codeIn.value);
  const friendCode = cleanFriend(friendIn.value);
  mark(codeIn, false);
  mark(friendIn, false);
  if (!code) { mark(codeIn, true); codeIn.focus(); return show('no_code'); }
  if (!CODE_RE.test(code)) { mark(codeIn, true); codeIn.focus(); return show('bad_format'); }
  if (!FRIEND_RE.test(friendCode)) { mark(friendIn, true); friendIn.focus(); return show('bad_friend'); }

  btn.disabled = true;
  btn.textContent = tr('sending');
  msg.hidden = true;
  try {
    const res = await fetch(REDEEM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, friendCode }),
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (data && data.ok === true) {
      show('ok', true);
      codeIn.value = '';
    } else {
      const err = data && typeof data.error === 'string' ? data.error : (res.status === 429 ? 'too_many_tries' : 'server_error');
      if (err === 'bad_code' || err === 'expired' || err === 'used_up' || err === 'already_redeemed') mark(codeIn, true);
      if (err === 'farm_not_found') mark(friendIn, true);
      show(ERRORS.includes(err) ? err : 'server_error');
    }
  } catch {
    show('offline');
  } finally {
    btn.disabled = false;
    btn.textContent = tr('button');
  }
});
