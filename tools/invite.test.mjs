// What the invite page makes of 12 addresses, on each kind of device. Run from the repo root: node --test tools/invite.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';

const require = createRequire(import.meta.url);
const DIR = new URL('../hollowmere/invite/', import.meta.url).pathname;
const p = require(`${DIR}invite.js`);
const html = readFileSync(`${DIR}index.html`, 'utf8');
const BASE = 'https://studiohgames.com/hollowmere/invite';
const UTM = 'utm_source=invite&utm_medium=friend';

// [what, address part, code, key]
const ADDRESSES = [
  ['good, as shared today', '?c=K7MPQ2', 'K7MPQ2', null],
  ['from 1.2, with the key', '?c=K7MPQ2&i=x4tq8wzn', 'K7MPQ2', 'x4tq8wzn'],
  ['old, with a source', '?c=K7MPQ2&s=postcard', 'K7MPQ2', null],
  ['the other old name', '?code=K7MPQ2', 'K7MPQ2', null],
  ['small letters', '?c=k7mpq2', 'K7MPQ2', null],
  ['space and dash', '?c=K7M-PQ2%20', 'K7MPQ2', null],
  ['too long', '?c=K7MPQ2K7MPQ2&i=x4tq8wzn', null, null],
  ['lookalike letters', '?c=K7MPO0', null, null],
  ['script text as code', '?c=%3Cscript%3Ealert(1)%3C%2Fscript%3E', null, null],
  ['script text as key', '?c=K7MPQ2&i=%22%3E%3Cimg%20src%3Dx%3E', 'K7MPQ2', null],
  ['foreign parts', '?fbclid=abc&c=K7MPQ2&utm_source=x&i=x4tq8wzn', 'K7MPQ2', 'x4tq8wzn'],
  ['none', '', null, null],
];

for (const [what, search, code, key] of ADDRESSES) {
  test(`address: ${what}`, () => {
    const inv = p.readLink(search);
    assert.deepEqual(inv, { code, key });
    const part = code ? `c=${code}${key ? `&i=${key}` : ''}` : '';
    const link = code ? `${BASE}?${part}` : BASE;
    // iPhone: what is copied and what the banner carries
    assert.equal(p.inviteLink(inv), link);
    assert.equal(p.bannerContent(inv), `app-id=6826611308, app-argument=${link}`);
    // Android: what Google Play hands to the game, and "I already have the game"
    const play = new URL(p.playLink(inv));
    assert.deepEqual([...play.searchParams.keys()], ['id', 'referrer']);
    assert.equal(play.searchParams.get('id'), 'com.camelotcoding.hollowmere');
    assert.equal(play.searchParams.get('referrer'), part ? `${part}&${UTM}` : UTM);
    const open = p.openLink(inv);
    assert.ok(open.startsWith(`intent://${link.slice(8)}#Intent;scheme=https;package=com.camelotcoding.hollowmere;`));
    assert.equal(decodeURIComponent(/browser_fallback_url=([^;]+);end$/.exec(open)[1]), link);
  });
}

test('devices', () => {
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
  const is = (userAgent, maxTouchPoints = 0) => p.deviceOf({ userAgent, maxTouchPoints });
  assert.equal(is('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Instagram 300', 5), 'iphone');
  assert.equal(is('Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X)', 5), 'iphone');
  assert.equal(is(MAC, 5), 'iphone'); // an iPad that says it is a Mac
  assert.equal(is(MAC, 0), 'computer');
  assert.equal(is('Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/130 Mobile', 5), 'android');
  assert.equal(is('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 10), 'computer');
  assert.equal(is('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/130'), 'computer');
});

test('language', () => {
  assert.equal(p.pickLang('', ['de-AT', 'en']), 'de');
  assert.equal(p.pickLang('', ['zh-TW']), 'zh-Hant');
  assert.equal(p.pickLang('', ['pt-PT']), 'pt-BR');
  assert.equal(p.pickLang('', ['nl', 'fr']), 'fr');
  assert.equal(p.pickLang('', ['xx']), 'en');
  assert.equal(p.pickLang('?lang=ja', ['de']), 'ja');
});

test('the page shows exactly the words of en.json, and every language file has the same keys', () => {
  const en = JSON.parse(readFileSync(`${DIR}i18n/en.json`, 'utf8'));
  const seen = new Set();
  for (const [, key, text] of html.matchAll(/data-i18n="(\w+)"[^>]*>(.*?)<\/(?:title|h1|p|span|a)>/g)) {
    assert.equal(text.replace(/<\/?b>/g, '*'), en[key], key);
    seen.add(key);
  }
  assert.deepEqual([...seen].sort(), Object.keys(en).sort());
  for (const code of p.LANGS) {
    const f = `${DIR}i18n/${code}.json`;
    if (!existsSync(f)) continue; // not translated yet: the page stays English
    const words = JSON.parse(readFileSync(f, 'utf8'));
    assert.deepEqual(Object.keys(words).sort(), Object.keys(en).sort(), code);
    for (const k in en) assert.equal(words[k].split('*').length, en[k].split('*').length, `${code} ${k}`);
  }
});

test('the code stays on the page: no Analytics, nothing loaded from elsewhere, no referrer', () => {
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  const code = html + readFileSync(`${DIR}invite.js`, 'utf8') + readFileSync(`${DIR}qr.js`, 'utf8');
  assert.doesNotMatch(code, /googletagmanager|gtag|fonts\.g|location\.(replace|assign|href\s*=)|http-equiv/);
  for (const [, url] of html.matchAll(/(?:\bsrc="|<link[^>]+href="|url\(')([^"']+)/g)) assert.doesNotMatch(url, /^(https?:)?\/\//, url);
});

test('each phone page also leads to the other store, the computer page does not need it', () => {
  const line = (on, id, key, store) => new RegExp(`<p class="other" data-on="${on}"><a id="${id}" href="${store}[^"]+" data-i18n="${key}">`);
  assert.match(html, line('iphone', 'other-play', 'other_android', 'https://play\\.google\\.com/'));
  assert.match(html, line('android', 'other-apple', 'other_iphone', 'https://apps\\.apple\\.com/'));
  assert.equal(html.match(/class="other"/g).length, 2);
  // the Play link there gets the same referrer as the main button
  assert.match(readFileSync(`${DIR}invite.js`, 'utf8'), /byId\('play'\)\.href = byId\('other-play'\)\.href = playLink\(inv\)/);
});

test('preview card', () => {
  const og = Object.fromEntries([...html.matchAll(/<meta property="og:([\w:]+)" content="([^"]+)">/g)].map((m) => [m[1], m[2]]));
  assert.ok(og.description.length < 80);
  assert.equal(og.url, `${BASE}/`);
  const file = `${DIR}${og.image.replace(`${BASE}/`, '')}`;
  assert.ok(statSync(file).size < 300 * 1024);
});
