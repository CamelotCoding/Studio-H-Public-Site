// Admin page › Send a gift: calls to the adminGift server function, and plain wording for everything that can go wrong.
import { idToken } from './fb.js';

const URL_GIFT = 'https://us-central1-hollowmere-camelot.cloudfunctions.net/adminGift';
const TIMEOUT_MS = 180_000; // a check of every player can take a while

const ERRORS = {
  signed_out: 'You have been signed out. Sign in again; your draft is saved on this device.',
  not_admin: 'Your sign-in has ended or this account is not allowed to send gifts. Sign out, then sign in with the admin email. Your draft is saved on this device.',
  bad_origin: 'Gifts can only be sent from the admin page on studiohgames.com.',
  bad_reward: 'Nothing in this gift can be given. Remove it and pick again from the list.',
  too_large: 'This gift is too big for one send. Split it into two.',
  too_many: "That's too many in a short time. Wait an hour and try again (sends to everyone are limited to 10 a day).",
  bad_token: 'This check is no longer valid. Check again before sending.',
  token_expired: 'This check has run out. Check again before sending.',
  token_used: 'This was already sent.',
  changed: 'The gift changed after the check. Check again before sending.',
  not_found: "This send can't be found any more.",
  no_reply: "Couldn't reach the gift service. Check your internet connection and try again.",
  server_error: 'The gift service had a problem. Wait a minute, then try again.',
};

/** An error with a message the owner can read. `code` is the server's error; `unsure` = the request may have gone through. */
function giftError(code, detail, unsure = false) {
  const text = ERRORS[code] || `The gift service refused this${typeof detail === 'string' && detail ? `: ${detail}` : ` (${code})`}.`;
  return Object.assign(new Error(text), { code, detail, unsure });
}

/** One adminGift action; resolves to the reply, or throws a giftError. */
export async function giftCall(action, body = {}) {
  let token = '';
  try {
    token = await idToken();
  } catch (e) {
    throw giftError(e && e.code === 'auth/network-request-failed' ? 'no_reply' : 'signed_out');
  }
  if (!token) throw giftError('signed_out');
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  let res;
  let data = null;
  try {
    res = await fetch(URL_GIFT, {
      method: 'POST', signal: stop.signal, cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...body }),
    });
    data = await res.json();
  } catch {
    if (!res) throw giftError('no_reply', '', true);
  } finally {
    clearTimeout(timer);
  }
  if (data && data.ok === true) return data;
  if (data && typeof data.error === 'string') throw giftError(data.error, data.detail, res.status >= 500);
  if (res.status === 401) throw giftError('signed_out');
  if (res.status === 403) throw giftError('not_admin');
  throw giftError('server_error', '', true);
}
