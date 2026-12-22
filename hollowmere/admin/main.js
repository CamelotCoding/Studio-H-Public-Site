// Admin page: sign-in flow (email link), the admin check, then the gift, promo code and reported-name tools.
import { sendLink, isReturnLink, savedEmail, finishLink, onUser, logOut, isAdmin, errText } from './fb.js';
import { loadCatalog, datalistsHtml } from './picks.js';
import { promoSection } from './promo.js';
import { reportsSection } from './reports.js';
import { giftSection } from './send.js';

const $ = (id) => document.getElementById(id);
const views = ['v-loading', 'v-signin', 'v-sent', 'v-confirm', 'v-denied', 'v-tools'];
const view = (id) => views.forEach((v) => { $(v).hidden = v !== id; });

let toastTimer = 0;
function say(text, kind = 'good') {
  const t = $('ad-toast');
  t.textContent = text;
  t.className = `ad-toast ${kind}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
}

$('f-signin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('in-email').value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say('Enter a valid email address.', 'warn');
  const b = e.submitter || $('f-signin').querySelector('button');
  b.disabled = true;
  try {
    await sendLink(email);
    $('sent-to').textContent = email;
    view('v-sent');
  } catch (err) {
    say(errText(err), 'warn');
  } finally {
    b.disabled = false;
  }
});

async function complete(email) {
  try {
    await finishLink(email);
  } catch (err) {
    say(errText(err), 'warn');
    history.replaceState(null, '', location.pathname);
    view('v-signin');
  }
}

$('f-confirm').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = $('in-confirm').value.trim();
  if (email) complete(email);
});

document.querySelectorAll('[data-signout]').forEach((b) => b.addEventListener('click', () => logOut()));

let started = false;
async function showTools() {
  if (started) return view('v-tools');
  started = true;
  view('v-tools');
  try {
    await loadCatalog();
    $('ad-lists').innerHTML = datalistsHtml();
  } catch {
    say('catalog.json did not load: type ids directly.', 'warn');
  }
  giftSection($('sec-gift'), say);
  await Promise.all([promoSection($('sec-promo'), say), reportsSection($('sec-reports'), say)]);
}

const returning = isReturnLink();
if (returning) {
  const email = savedEmail();
  if (email) complete(email);
  else view('v-confirm');
}

onUser(async (user) => {
  if (!user) {
    started = false;
    if (!returning || !isReturnLink()) view('v-signin');
    return;
  }
  view('v-loading');
  $('who').textContent = user.email || user.uid;
  if (await isAdmin(user.uid)) return showTools();
  $('denied-uid').textContent = user.uid;
  $('denied-email').textContent = user.email || '';
  view('v-denied');
});
