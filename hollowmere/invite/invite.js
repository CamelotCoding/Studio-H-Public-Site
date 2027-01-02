// Invite page: reads the friend's link, shows the right store for the device and keeps the invitation on the way there.
(function () {
  'use strict';

  // Set to true on the day version 1.2 is live on Google Play (then the link makes the friendship by itself).
  const GAME_12_LIVE = false;

  const PAGE = 'https://studiohgames.com/hollowmere/invite';
  const APP_ID = '6826611308';
  const PACKAGE = 'com.camelotcoding.hollowmere';
  const PLAY = `https://play.google.com/store/apps/details?id=${PACKAGE}`;

  // Same rule as the game: 6 characters without lookalikes (no 0/O, 1/I/L); capitals, spaces and dashes don't matter.
  const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
  // `i`, the inviter's key from version 1.2 on (8 characters planned); handed on exactly as it came.
  const KEY_RE = /^[A-Za-z0-9]{6,32}$/;

  /** What an address holds: a clean friend code and key, or null for each. A key without a good code is dropped. */
  function readLink(search) {
    const q = new URLSearchParams(search);
    const code = (q.get('c') || q.get('code') || '').toUpperCase().replace(/[\s\-_.]/g, '');
    if (!CODE_RE.test(code)) return { code: null, key: null };
    const key = q.get('i') || '';
    return { code, key: KEY_RE.test(key) ? key : null };
  }

  /** The invitation part shared by every link we build: `c=CODE&i=KEY`, `c=CODE` or nothing. */
  const params = (inv) => (inv.code ? `c=${inv.code}${inv.key ? `&i=${inv.key}` : ''}` : '');

  const inviteLink = (inv) => (inv.code ? `${PAGE}?${params(inv)}` : PAGE);

  /** Google Play hands `referrer` to the game after the install. */
  function playLink(inv) {
    const ref = [params(inv), 'utm_source=invite&utm_medium=friend'].filter(Boolean).join('&');
    return `${PLAY}&referrer=${encodeURIComponent(ref)}`;
  }

  /** Opens the installed Android game, also from the browsers inside other apps; without the game this page again. */
  function openLink(inv) {
    const link = inviteLink(inv);
    return `intent://${link.replace('https://', '')}#Intent;scheme=https;package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(link)};end`;
  }

  const bannerContent = (inv) => `app-id=${APP_ID}, app-argument=${inviteLink(inv)}`;

  /** 'iphone' (iPad too, also one that says it is a Mac), 'android' or 'computer'. */
  function deviceOf(nav) {
    const ua = nav.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return 'iphone';
    return /Android/.test(ua) ? 'android' : 'computer';
  }

  // Page text: the HTML is English; i18n/<code>.json replaces it (flat keys, a missing key or file stays English).
  const LANGS = ['en', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pl', 'pt-BR', 'ru', 'th', 'tr', 'uk', 'vi', 'zh-Hans', 'zh-Hant'];

  /** ?lang=<code>, else the browser's preferred languages matched to ours, else English (as on the redeem page). */
  function pickLang(search, languages) {
    const asked = new URLSearchParams(search).get('lang');
    if (asked && LANGS.includes(asked)) return asked;
    for (const raw of languages) {
      const tag = String(raw).toLowerCase();
      if (tag.startsWith('zh')) return /hant|tw|hk|mo/.test(tag) ? 'zh-Hant' : 'zh-Hans';
      if (tag.startsWith('pt')) return 'pt-BR';
      const hit = LANGS.find((l) => l === tag.split('-')[0]);
      if (hit) return hit;
    }
    return 'en';
  }

  if (typeof module !== 'undefined') module.exports = { readLink, inviteLink, playLink, openLink, bannerContent, deviceOf, pickLang, LANGS };
  if (typeof document === 'undefined') return;

  const inv = readLink(location.search);
  const device = deviceOf(navigator);
  const root = document.documentElement;
  root.dataset.device = device;
  root.dataset.code = inv.code ? 'yes' : 'no';
  root.dataset.game = GAME_12_LIVE ? 'v12' : 'now';

  if (device === 'iphone') {
    const banner = document.createElement('meta');
    banner.name = 'apple-itunes-app';
    banner.content = bannerContent(inv);
    document.head.append(banner);
  }

  /** Copies while the tap is still being handled, so the store may open right after. */
  function copyNow(text) {
    const box = document.createElement('textarea');
    box.value = text;
    box.readOnly = true;
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.append(box);
    box.select();
    box.setSelectionRange(0, text.length);
    let done = false;
    try { done = document.execCommand('copy'); } catch { /* refused: the second way below */ }
    box.remove();
    if (!done && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => { /* refused: the store opens anyway */ });
  }

  /** Words between *stars* become bold. */
  function setText(node, text) {
    node.replaceChildren(...text.split('*').map((part, n) => {
      if (n % 2 === 0) return part;
      const b = document.createElement('b');
      b.textContent = part;
      return b;
    }));
  }

  async function applyLang() {
    const lang = pickLang(location.search, navigator.languages || [navigator.language || '']);
    if (lang === 'en') return;
    try {
      const res = await fetch(`/hollowmere/invite/i18n/${lang}.json`);
      if (!res.ok) return;
      const words = await res.json();
      root.lang = lang;
      document.querySelectorAll('[data-i18n]').forEach((n) => { if (words[n.dataset.i18n]) setText(n, words[n.dataset.i18n]); });
    } catch { /* stays English */ }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const byId = (id) => document.getElementById(id);
    byId('code').textContent = inv.code || '';
    byId('play').href = byId('other-play').href = playLink(inv);
    byId('have').href = openLink(inv);
    if (device === 'iphone' && inv.code) byId('apple').addEventListener('click', () => copyNow(inviteLink(inv)));
    if (device === 'computer') {
      byId('qr').insertAdjacentHTML('afterbegin', window.qrSvg(inviteLink(inv)));
      byId('qr').hidden = false;
    }
    applyLang();
  });
})();
