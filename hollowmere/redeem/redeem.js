// Redeem page: checks the gift code and friend code, sends them to the redeem function and shows the result.

// The redeem Cloud Function (Firebase project hollowmere-camelot, region us-central1). Set the final URL here.
const REDEEM_URL = 'https://us-central1-hollowmere-camelot.cloudfunctions.net/promoRedeem';

// Same rules as the game: codes are 3-32 of A-Z, 0-9 and dashes; friend codes are 6 characters
// from an alphabet without lookalikes (no 0/O, 1/I/L).
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$/;
const FRIEND_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

const MESSAGES = {
  ok: 'Your gift is waiting in your Friends inbox in Hollowmere. Open the game, tap Friends, then Inbox to collect it.',
  no_code: 'Please enter your gift code.',
  bad_format: "That doesn't look like a gift code. Codes look like ABCD-1234.",
  bad_friend: 'Friend codes have 6 letters and numbers, like K7QM2P.',
  bad_code: "We couldn't find that code. Please check it and try again.",
  expired: 'Sorry, this code has expired.',
  used_up: 'Sorry, this code has already been used up.',
  already_redeemed: 'This farm has already redeemed this code.',
  farm_not_found: "We couldn't find a farm with that friend code. Please check it in the game and try again.",
  not_for_child: "Sorry, this code can't be used on this farm.",
  too_many_tries: 'Too many tries. Please wait a little while and try again.',
  server_error: 'Something went wrong on our side. Please try again in a few minutes.',
  offline: "We couldn't reach the gift service. Please check your connection and try again.",
};

const form = document.getElementById('rd-form');
const codeIn = document.getElementById('rd-code');
const friendIn = document.getElementById('rd-friend');
const btn = document.getElementById('rd-send');
const msg = document.getElementById('rd-msg');

const cleanCode = (s) => String(s || '').toUpperCase().replace(/[\s_]+/g, '').replace(/[‐-―]/g, '-');
const cleanFriend = (s) => String(s || '').toUpperCase().replace(/[\s\-_.]/g, '');

function show(key, good) {
  msg.textContent = MESSAGES[key] || MESSAGES.server_error;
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
  btn.textContent = 'Sending…';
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
      show(MESSAGES[err] ? err : 'server_error');
    }
  } catch {
    show('offline');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Redeem';
  }
});
