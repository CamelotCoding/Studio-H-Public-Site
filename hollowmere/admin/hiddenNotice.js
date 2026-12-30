// Admin page › Hidden names: writes a moderation decision, and tells the player once about a hidden name (through adminGift, without a gift).
//
// Never twice: moderation/{uid} may only hold status, name, at and by, so the message is remembered in `by`:
// "<admin uid> msg:<jobId>:<ms>" from just BEFORE the send, "<admin uid> told:<jobId>:<ms>" once it arrived. The job id is the
// send's own key (the server makes it from the single-use send token), so any device can ask the server what became of it.
import { db, auth } from './fb.js';
import {
  collection, doc, getDoc, getDocs, runTransaction, writeBatch, query, where,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { giftCall } from './sendApi.js';
import { TEXTS } from './hiddenNameTexts.js';

const TOKEN_GONE_MS = 20 * 60_000; // a send token dies after 15 minutes: an unused one can't be sent any more after this
const POLL_MS = 2000;
const POLLS = 20;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const modRef = (uid) => doc(db, 'moderation', uid);
/** Names as moderation docs store them. */
export const cut = (name) => String(name ?? '').slice(0, 24);

/** The message noted in a moderation doc's `by`: { job, at, done }, or null when none was started. */
export function noteOf(by) {
  const m = / (msg|told):([a-f0-9]{32}):(\d+)$/.exec(String(by ?? ''));
  return m ? { job: m[2], at: Number(m[3]), done: m[1] === 'told' } : null;
}
const noteText = (n) => (n ? ` ${n.done ? 'told' : 'msg'}:${n.job}:${n.at}` : '');

/** Approve the name (shown again) or hide it, then clear its reports and flags. A message already sent about this same name stays noted. */
export async function moderate(target, status, name) {
  const stored = cut(name);
  await runTransaction(db, async (tx) => {
    const old = await tx.get(modRef(target));
    const note = old.exists() && old.data().name === stored ? noteOf(old.data().by) : null;
    tx.set(modRef(target), { status, name: stored, at: Date.now(), by: auth.currentUser.uid + noteText(note) });
  });
  const reps = await getDocs(query(collection(db, 'reports'), where('target', '==', target)));
  const flags = await getDocs(collection(db, 'flags', target, 'from'));
  const refs = [...reps.docs, ...flags.docs].map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
}

/** The farm's own friend code; '' when it has none or the code belongs to another farm. */
async function codeOf(uid, profile) {
  const code = profile && profile.code;
  if (typeof code !== 'string' || !/^[A-Z2-9]{6}$/.test(code)) return '';
  const c = await getDoc(doc(db, 'codes', code));
  return c.exists() && c.data().uid === uid ? code : '';
}

const profileOf = async (uid) => {
  const p = await getDoc(doc(db, 'profiles', uid));
  return p.exists() ? p.data() : null;
};

/** What the confirm step shows: the current name, whether a message can go, its language, and whether this name's message was sent. */
export async function prepare(uid) {
  const [profile, mod] = await Promise.all([profileOf(uid), getDoc(modRef(uid))]);
  const name = cut(profile && profile.name);
  const code = await codeOf(uid, profile);
  const note = mod.exists() && mod.data().name === name ? noteOf(mod.data().by) : null;
  let lang = '';
  if (code && !(note && note.done)) {
    // a failed look-up only means the language isn't known
    const r = await giftCall('lookup', { friendCodes: [code] }).catch(() => null);
    const found = r && r.players && r.players[0] && r.players[0].language;
    if (typeof found === 'string' && Object.hasOwn(TEXTS, found)) lang = found;
  }
  return { exists: !!profile, name, code, lang, told: !!(note && note.done) };
}

/** What is sent. The notification has room for a short line only, so it carries the title. */
export function noticeMessage(lang) {
  const { title, text } = TEXTS[lang] || TEXTS.en;
  return { title, text, push: { title: 'Studio H', body: title } };
}

const jobIdOf = async (token) => {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
};

/** Changes the note only while this name is still hidden and the note is still the one we know (another device may be sending). */
async function setNote(uid, name, was, note) {
  await runTransaction(db, async (tx) => {
    const s = await tx.get(modRef(uid));
    const m = s.exists() ? s.data() : {};
    const now = noteOf(m.by);
    if (m.status !== 'hidden' || m.name !== name || (now && now.job) !== (was && was.job)) throw new Error('This name was changed on another device. Reload the list first.');
    tx.set(modRef(uid), { status: m.status, name: m.name, at: m.at, by: String(m.by).split(' ')[0] + noteText(note) });
  });
}

/** Sends whose answer never came, for another try with the same single-use token. */
const open = new Map();

/** Follows a started job to its end; null when the server never got the send. */
async function follow(job) {
  for (let i = 0; i < POLLS; i++) {
    let s;
    try {
      s = await giftCall('status', { jobId: job });
    } catch (e) {
      if (e.code === 'not_found') return null;
      throw e;
    }
    if (s.state === 'done') return s;
    if (s.state === 'failed') break;
    await wait(POLL_MS);
  }
  throw new Error('The send is not finished yet. Tap Send message again in a minute; it goes on with the same message.');
}

async function finish(uid, name, note, result) {
  open.delete(uid);
  if (!(result.sent >= 1)) {
    await setNote(uid, name, note, null);
    throw new Error("This player can't be reached any more.");
  }
  await setNote(uid, name, note, { ...note, done: true });
}

async function start(uid, name, note, plan) {
  try {
    await giftCall('send', plan);
  } catch (e) {
    if (e.unsure) throw new Error(`${e.message} We can't tell yet if it went out: tap Send message to check. It is never sent twice.`);
    if (e.code !== 'token_used') {
      // refused for certain, and nobody else has this token: a new try may start from scratch
      open.delete(uid);
      await setNote(uid, name, note, null);
      throw e;
    }
  }
  const result = await follow(note.job);
  if (!result) throw new Error('The gift service had a problem. Tap Send message again.');
  await finish(uid, name, note, result);
}

/** Tells the player that `name` is hidden, once. Resolves to { already } or { waits } (an old game shows it after its update); throws when it wasn't sent. */
export async function sendNotice(uid, rawName, lang) {
  const name = cut(rawName);
  const mod = await getDoc(modRef(uid));
  if (!mod.exists() || mod.data().status !== 'hidden' || mod.data().name !== name) throw new Error('This name is not hidden any more.');
  const old = noteOf(mod.data().by);
  if (old && old.done) return { already: true };
  if (old) {
    const result = await follow(old.job);
    if (result) {
      await finish(uid, name, old, result);
      return { already: true };
    }
    const plan = open.get(uid);
    if (plan && plan.job === old.job) {
      await start(uid, name, old, plan.body);
      return {};
    }
    if (Date.now() - old.at < TOKEN_GONE_MS) throw new Error('A message was just started here or on another device. Try again in 20 minutes, so it can never arrive twice.');
  }
  const profile = await profileOf(uid);
  if (!profile || cut(profile.name) !== name) throw new Error('This player already has a new name, so no message is needed.');
  const code = await codeOf(uid, profile);
  if (!code) throw new Error('This farm has no friend code, so no message can reach it.');
  const target = { mode: 'players', friendCodes: [code] };
  const message = noticeMessage(lang);
  const check = await giftCall('preview', { target, message });
  if (check.count !== 1) throw new Error("This player can't be reached.");
  const note = { job: await jobIdOf(check.sendToken), at: Date.now(), done: false };
  await setNote(uid, name, old, note);
  const body = { target, message, sendToken: check.sendToken };
  open.set(uid, { job: note.job, body });
  await start(uid, name, note, body);
  return { waits: check.waitingForUpdate > 0 };
}
