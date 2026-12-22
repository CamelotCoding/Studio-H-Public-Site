// Admin page › Send a gift: ties the steps together (form → check → confirm → send → progress) and guards against sending twice.
import { giftCall } from './sendApi.js';
import { formHtml, wireForm } from './sendForm.js';
import { wireWho } from './sendWho.js';
import { reviewHtml, confirmHtml, progressHtml, resultHtml, lostHtml, historyHtml } from './sendReview.js';
import { loadDraft, saveDraft, clearDraft } from './sendDraft.js';
import { esc } from './picks.js';

const CHECK_LASTS_MS = 14 * 60_000; // the server's check runs out after 15 minutes
const ARM_MS = 800; // the confirm buttons wait this long, so a double tap on Send… can't also press them
const POLL_MS = 2000;
const RETRY_MS = 90_000; // the server waits a minute before it retries a stopped send
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** The "Send a gift" section. `say(text, kind)` shows a message. */
export function giftSection(root, say) {
  const draft = loadDraft();
  root.innerHTML = `<details class="ad-card ad-new sg"${draft ? ' open' : ''}><summary class="ad-h">Send a gift or message</summary>
    ${formHtml()}
    <div class="ad-actions sg-check"><button type="button" class="ad-btn primary" data-check>Check before sending</button><button type="button" class="ad-btn ghost" data-clear>Clear all</button></div>
    <section class="sg-step sg-review" aria-live="polite" hidden></section>
    <div class="ad-row-h"><h3>Recent sends</h3><button type="button" class="ad-btn small ghost" data-history>Refresh</button></div>
    <div class="sg-recent"></div></details>`;
  const q = (sel) => root.querySelector(sel);
  const box = q('.sg-form');
  const review = q('.sg-review');
  const checkBtn = q('[data-check]');
  const form = wireForm(box, (t) => say(t, 'warn'));
  const who = wireWho(box, say, () => edited(true));
  let plan = null; // exactly what was checked: { target, message, found, missing, reply }
  let edits = 0; // rises with every edit, so a check that comes back late is thrown away
  let sending = false;
  let last = ''; // the form as last seen: a field that only loses focus is not an edit

  const showReview = (html) => { review.innerHTML = html; review.hidden = !html; };
  const dropPlan = (note) => {
    if (!plan) return;
    plan = null;
    showReview(note ? `<p class="ad-note">${note}</p>` : '');
  };
  function edited(force) {
    const now = form.draft();
    if (sending || (force !== true && JSON.stringify(now) === last)) return;
    last = JSON.stringify(now);
    edits++;
    who.refresh();
    form.refresh();
    if (plan) dropPlan('You changed something, so tap "Check before sending" again.');
    saveDraft(now);
  }

  const history = async () => {
    const list = q('.sg-recent');
    try {
      const h = await giftCall('history');
      list.innerHTML = historyHtml(h.sends || []);
    } catch (e) {
      list.innerHTML = `<p class="ad-note bad">${esc(e.message)}</p>`;
    }
  };

  const stay = (e) => e.preventDefault(); // the browser asks before leaving a send that isn't finished
  const busy = (on) => {
    window[on ? 'addEventListener' : 'removeEventListener']('beforeunload', stay);
    sending = on;
    box.disabled = on;
    checkBtn.disabled = on;
    q('[data-clear]').disabled = on;
  };

  const check = async () => {
    const problem = form.problem();
    if (problem) return say(problem, 'warn');
    const message = form.message();
    let target = { mode: 'all', filters: form.filters() };
    let found = [];
    let missing = [];
    if (form.who() === 'players') {
      const players = who.players();
      if (!players) return say('Tap Look up first, to see who the friend codes belong to.', 'warn');
      found = players.filter((p) => p.found);
      missing = players.filter((p) => !p.found).map((p) => p.code);
      if (!found.length) return say('None of these friend codes were found.', 'warn');
      target = { mode: 'players', friendCodes: found.map((p) => p.code) };
    }
    const at = edits;
    checkBtn.disabled = true;
    checkBtn.textContent = 'Checking…';
    try {
      const reply = await giftCall('preview', { target, message });
      if (at !== edits) return say('You changed something during the check. Please check again.', 'warn');
      plan = { target, message, found, missing, reply };
      const mine = plan;
      setTimeout(() => { if (plan === mine && !sending) dropPlan('This check has run out. Tap "Check before sending" again.'); }, CHECK_LASTS_MS);
      showReview(reviewHtml(plan, reply));
      review.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      dropPlan();
      say(e.message, 'warn');
    } finally {
      checkBtn.disabled = false;
      checkBtn.textContent = 'Check before sending';
    }
  };

  /** An empty form and no draft: after a send, or Clear all. */
  const empty = () => {
    plan = null;
    form.load({});
    last = JSON.stringify(form.draft());
    form.refresh();
    who.refresh();
    clearDraft();
  };

  /** Follows a send until it ends. Each status call also carries the send on, so a long one needs this page open. */
  const follow = async (jobId, total, retryUntil = 0) => {
    let misses = 0;
    let s = { sent: 0, total };
    for (;;) {
      if (!review.isConnected) return;
      showReview(progressHtml(s));
      try {
        s = await giftCall('status', { jobId });
        misses = 0;
        if (s.state === 'done' || (s.state === 'failed' && Date.now() > retryUntil)) return showReview(resultHtml(s, jobId));
      } catch (e) {
        if (++misses >= 5 || e.code === 'not_found' || e.code === 'not_admin' || e.code === 'signed_out') return showReview(lostHtml(e.message, jobId));
      }
      await wait(POLL_MS);
    }
  };

  /** Carries on a send that stopped or whose page was closed. */
  const finish = async (jobId) => {
    if (sending) return;
    plan = null;
    busy(true);
    review.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    await follow(jobId, 0, Date.now() + RETRY_MS);
    busy(false);
    void history();
  };

  const send = async () => {
    if (sending || !plan) return;
    const { target, message, reply } = plan;
    busy(true);
    showReview('<h3>Sending…</h3><p class="ad-note">Please wait.</p>');
    try {
      const { jobId } = await giftCall('send', { target, message, sendToken: reply.sendToken });
      empty();
      await follow(jobId, reply.count);
    } catch (e) {
      plan = null;
      if (e.code === 'token_used' && e.detail) {
        empty();
        await follow(e.detail, reply.count);
      } else showReview(e.unsure
        ? `<h3>We can't tell if it was sent</h3><p class="ad-note bad">${esc(e.message)}</p><p>Tap Refresh next to Recent sends first. If it is listed there, don't send it again. Your draft is still above.</p>`
        : `<h3>Not sent</h3><p class="ad-note bad">${esc(e.message)}</p><p>Your draft is still above. Tap "Check before sending" to try again.</p>`);
    } finally {
      busy(false);
      void history();
    }
  };

  const ask = () => {
    const go = q('.sg-go');
    go.innerHTML = confirmHtml(plan, plan.reply);
    const yes = go.querySelector('[data-yes]');
    const typed = go.querySelector('[data-type-send]');
    let armed = false;
    const update = () => { yes.disabled = !armed || (!!typed && typed.value.trim().toUpperCase() !== 'SEND'); };
    setTimeout(() => { armed = true; go.querySelector('[data-no]').disabled = false; update(); }, ARM_MS);
    if (typed) typed.addEventListener('input', update);
    go.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  for (const type of ['input', 'change']) box.addEventListener(type, edited);
  box.addEventListener('click', (e) => { if (e.target.closest('[data-add], [data-rm]')) edited(); });
  // Enter in a picker adds the pick, as on a keyboard "Go" key
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.dataset.pick) box.querySelector(`[data-add="${e.target.dataset.pick}"]`).click();
  });
  checkBtn.addEventListener('click', check);
  q('[data-clear]').addEventListener('click', () => {
    if (!confirm('Clear everything you typed here?')) return;
    edits++;
    empty();
    showReview('');
  });
  q('[data-history]').addEventListener('click', history);
  review.addEventListener('click', (e) => {
    if (e.target.closest('[data-send]') && plan) ask();
    else if (e.target.closest('[data-no]') && plan) showReview(reviewHtml(plan, plan.reply));
    else if (e.target.closest('[data-yes]')) void send();
    else if (e.target.closest('[data-finish]')) void finish(e.target.closest('[data-finish]').dataset.finish);
    else if (e.target.closest('[data-another]')) { showReview(''); q('.sg').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  q('.sg-recent').addEventListener('click', (e) => {
    const b = e.target.closest('[data-finish]');
    if (b) void finish(b.dataset.finish);
  });
  const details = q('.sg');
  details.addEventListener('toggle', () => { if (details.open && !q('.sg-recent').innerHTML) void history(); });

  if (draft) form.load(draft);
  last = JSON.stringify(form.draft());
  form.refresh();
}
