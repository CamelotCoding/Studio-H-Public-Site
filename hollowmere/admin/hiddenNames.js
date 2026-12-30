// Admin page › Hidden names: the confirm step (hide a name and tell the player, or only tell them) and the list of hidden names.
import { db, errText } from './fb.js';
import {
  collection, doc, getDoc, getDocs, query, orderBy, limit, startAfter,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { esc } from './picks.js';
import { cardHtml } from './sendForm.js';
import { TEXTS } from './hiddenNameTexts.js';
import { cut, moderate, noteOf, noticeMessage, prepare, sendNotice } from './hiddenNotice.js';

const PAGE = 50; // decisions read at a time
const SHOW = 10; // hidden names a page tries to show
const names = new Intl.DisplayNames(['en'], { type: 'language' });
const date = (ms) => new Date(Number(ms) || 0).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
/** An untrusted name: escaped, and its text direction kept to itself. */
const nameHtml = (n) => `<bdi>${esc(n || '(no name)')}</bdi>`;
/** Why a player's last message failed, until the page is reloaded. */
const failed = new Map();

/** The confirm step inside a card, with the exact message. `hide` = hide the name first. `done` runs afterwards. */
export async function noticePanel(card, { uid, name, hide }, say, done) {
  if (card.querySelector('.hn-ask')) return;
  const box = document.createElement('div');
  box.className = 'hn-ask';
  box.innerHTML = '<p class="ad-note">Getting the player\'s language…</p>';
  const btns = card.querySelector('.ad-btns');
  btns.hidden = true;
  card.append(box);
  const close = () => { box.remove(); btns.hidden = false; };
  let p;
  try {
    p = await prepare(uid);
  } catch (e) {
    close();
    return say(errText(e), 'warn');
  }
  if (p.exists && p.name !== cut(name)) {
    close();
    say('This player has a new name in the meantime. The list was reloaded.', 'warn');
    return done();
  }
  const tell = !!p.code && !p.told;
  if (!hide && !tell) {
    close();
    say(p.told ? 'This player already got the message.' : 'This farm has no friend code, so no message can reach it.', 'warn');
    return p.told ? done() : undefined;
  }
  const lang = p.lang || 'en';
  const no = p.told ? 'The player already got the message about this name, so it is not sent again.' : 'This farm has no friend code, so the player can\'t get a message.';
  box.innerHTML = `<p><b>${hide ? 'Hide' : 'Send the message about'} ${nameHtml(name)}${hide ? '?' : ''}</b>${hide ? ' Others see "A cozy farm" until there is a new name.' : ''}</p>
    ${tell ? `<label class="ad-field">Message language<select data-lang>${Object.keys(TEXTS).map((c) => `<option value="${c}"${c === lang ? ' selected' : ''}>${esc(names.of(c))}</option>`).join('')}</select>
      <small>${p.lang ? "The player's game language." : "The player's language isn't known, so English is picked."}</small></label>
      <p class="hn-label">The player gets this message:</p><div data-msg></div>
      <p class="ad-note">Phone notification: <b data-push></b></p>` : `<p class="ad-note bad">${no}</p>`}
    <div class="ad-actions"><button type="button" class="ad-btn ghost" data-no>Not yet</button><button type="button" class="ad-btn primary" data-yes>${hide ? (tell ? 'Hide name and send' : 'Hide name') : 'Send message'}</button></div>`;
  const pick = box.querySelector('[data-lang]');
  const show = () => {
    const m = noticeMessage(pick.value);
    box.querySelector('[data-msg]').innerHTML = cardHtml(m);
    box.querySelector('[data-push]').textContent = `${m.push.title}: ${m.push.body}`;
  };
  if (pick) {
    show();
    pick.addEventListener('change', show);
  }
  box.querySelector('[data-no]').addEventListener('click', close);
  box.querySelector('[data-yes]').addEventListener('click', async () => {
    const to = pick ? pick.value : '';
    box.querySelectorAll('button, select').forEach((b) => { b.disabled = true; });
    box.querySelector('[data-yes]').textContent = 'Please wait…';
    if (hide) {
      try {
        await moderate(uid, 'hidden', name);
      } catch (e) {
        say(errText(e), 'warn');
        return done();
      }
    }
    const did = hide ? 'Name hidden. ' : '';
    if (!tell) say(did.trim(), 'good');
    else {
      try {
        const r = await sendNotice(uid, name, to);
        failed.delete(uid);
        say(did + (r.already ? 'The player already got the message.' : r.waits ? 'Message sent; it shows once they update the game.' : 'Message sent.'), 'good');
      } catch (e) {
        failed.set(uid, errText(e));
        say(`${did}The message was NOT sent.`, 'warn');
      }
    }
    await done();
  });
}

/** Hidden names, newest first. Decisions are read by date and approved ones left out, which needs no extra index. */
async function listHidden(after) {
  const rows = [];
  let next = after;
  do {
    const cons = [orderBy('at', 'desc'), ...(next ? [startAfter(next)] : []), limit(PAGE)];
    const docs = (await getDocs(query(collection(db, 'moderation'), ...cons))).docs;
    next = docs.length === PAGE ? docs[PAGE - 1] : null;
    for (const d of docs) if (d.data().status === 'hidden') rows.push({ uid: d.id, ...d.data() });
  } while (next && rows.length < SHOW);
  await Promise.all(rows.map(async (r) => {
    try {
      const p = await getDoc(doc(db, 'profiles', r.uid));
      r.now = p.exists() ? String(p.data().name ?? '') : null;
    } catch {
      r.now = undefined;
    }
  }));
  return { rows, next };
}

function rowHtml(r, i) {
  const same = typeof r.now === 'string' && cut(r.now) === r.name;
  const note = noteOf(r.by);
  const state = r.now === undefined ? "Current name couldn't be read" : r.now === null ? 'This farm no longer exists' : same ? 'Still the old name' : `Has a new name: ${nameHtml(r.now)}`;
  const told = note && note.done ? `Message sent ${date(note.at)}` : note ? 'Message started, not confirmed' : 'No message sent';
  const why = same && !(note && note.done) && failed.get(r.uid);
  return `<div class="ad-card ad-report">
    <div class="ad-who"><b>${nameHtml(r.name)}</b><small>Hidden ${date(r.at)} · ${told}</small><small class="${same ? 'hn-old' : 'hn-new'}">${state}</small><small class="ad-uid">${esc(r.uid)}</small></div>
    <div class="ad-btns"><button type="button" class="ad-btn small ghost" data-show="${i}">Show again</button>${same && !(note && note.done) ? `<button type="button" class="ad-btn small primary" data-tell="${i}">Send message</button>` : ''}</div>
    ${why ? `<p class="ad-note bad hn-why">The name is hidden, but the message wasn't sent: ${esc(why)}</p>` : ''}</div>`;
}

/** The "Hidden names" list under the report queue. `changed` runs after a name is shown again. */
export function hiddenSection(root, say, changed) {
  let rows = [];
  let next = null;

  const render = async (more = false) => {
    let page;
    try {
      page = await listHidden(more ? next : null);
    } catch (e) {
      root.innerHTML = `<div class="ad-row-h"><h2 class="ad-h">Hidden names</h2><button type="button" class="ad-btn small ghost" data-reload>Reload</button></div><p class="ad-note bad">${esc(errText(e))}</p>`;
      return;
    }
    const seen = new Set(more ? rows.map((r) => r.uid) : []);
    rows = [...(more ? rows : []), ...page.rows.filter((r) => !seen.has(r.uid))];
    next = page.next;
    root.innerHTML = `<div class="ad-row-h"><h2 class="ad-h">Hidden names</h2><button type="button" class="ad-btn small ghost" data-reload>Reload</button></div>
      ${rows.length ? rows.map(rowHtml).join('') : '<p class="ad-note">No hidden names.</p>'}
      ${next ? '<button type="button" class="ad-btn ghost" data-more>Load more hidden names</button>' : ''}`;
  };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-reload]')) return render();
    if (b.matches('[data-more]')) { b.disabled = true; return render(true); }
    if (b.dataset.tell !== undefined) {
      const r = rows[Number(b.dataset.tell)];
      return noticePanel(b.closest('.ad-report'), { uid: r.uid, name: r.name, hide: false }, say, render);
    }
    if (b.dataset.show === undefined) return;
    const r = rows[Number(b.dataset.show)];
    b.disabled = true;
    try {
      await moderate(r.uid, 'ok', r.name);
      say('Name is shown again.', 'good');
    } catch (err) {
      say(errText(err), 'warn');
    }
    await Promise.all([render(), changed()]);
  });

  return { render: () => render() };
}
