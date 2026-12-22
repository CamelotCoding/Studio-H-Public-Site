// Admin page › Send a gift: the final summary, the progress and result lines, and the list of recent sends.
import { esc, describeReward, nameOf, KINDS } from './picks.js';
import { cardHtml, describeFilters } from './sendForm.js';
import { farmLabel } from './sendWho.js';

export const n = (v) => (Number(v) || 0).toLocaleString('en-US');
export const people = (v, one = 'player') => `${n(v)} ${one}${Number(v) === 1 ? '' : 's'}`;
const SHOWN = 12;

function whoHtml(plan) {
  if (plan.target.mode === 'all') {
    const f = describeFilters(plan.target.filters);
    return f.length ? `Everyone who matches: ${f.map(esc).join(', ')}` : '<b>Everyone</b> (every player)';
  }
  const names = plan.found.slice(0, SHOWN).map((p) => `${esc(farmLabel(p))} <small>${esc(p.code)}</small>`);
  const more = plan.found.length - SHOWN;
  return `<ul>${names.map((x) => `<li>${x}</li>`).join('')}${more > 0 ? `<li>and ${n(more)} more</li>` : ''}</ul>`;
}

function skippedLines(plan, reply) {
  const out = [];
  const lost = plan.missing || [];
  if (lost.length) out.push(`${lost.length === 1 ? '1 friend code was' : `${n(lost.length)} friend codes were`} not found: ${lost.slice(0, SHOWN).join(', ')}${lost.length > SHOWN ? '…' : ''}`);
  if (reply.notFound) out.push(`${n(reply.notFound)} more friend code${reply.notFound === 1 ? '' : 's'} no longer found`);
  if (reply.skippedChildReward) out.push(`${people(reply.skippedChildReward, 'child account')} can't be given the store products or ad-free days in this gift`);
  return out;
}

/** The summary shown before sending. */
export function reviewHtml(plan, reply) {
  // the server says what can really be given; anything it dropped is named, never lost silently
  const message = { ...plan.message, reward: 'reward' in reply ? reply.reward : plan.message.reward };
  const gift = describeReward(message.reward);
  const dropped = describeReward(plan.message.reward).filter((x) => !gift.includes(x));
  const skipped = skippedLines(plan, reply);
  return `<h3>4. Check and send</h3>
    <p class="sg-total">${reply.count ? `<b>${people(reply.count)}</b> will get this${reply.waitingForUpdate ? `<br><small>${n(reply.waitingForUpdate)} of them on an old game version: it waits in their inbox until they update</small>` : ''}` : '<b>Nobody</b> would get this'}</p>
    <dl class="sg-sum">
      <dt>Who</dt><dd>${whoHtml(plan)}</dd>
      ${skipped.length ? `<dt>Left out</dt><dd><ul>${skipped.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd>` : ''}
      <dt>Gift</dt><dd>${gift.length ? `<ul>${gift.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : 'No gift, message only'}</dd>
      ${dropped.length ? `<dt>Can't be given (check these)</dt><dd class="sg-bad">${dropped.map(esc).join(', ')}</dd>` : ''}
      <dt>Phone notification</dt><dd>${message.push ? `<b>${esc(message.push.title)}</b><br>${esc(message.push.body)}<br><small>Goes to ${people(reply.devices, 'device')}</small>` : 'None'}</dd>
    </dl>
    <p class="sg-label">Message</p>${cardHtml(message)}
    ${reply.count ? '<div class="sg-go"><button type="button" class="ad-btn primary" data-send>Send…</button></div>' : '<p class="ad-note">Change who gets it, then check again.</p>'}`;
}

/** The second question before anything is sent; "Everyone" also has to type SEND. */
export function confirmHtml(plan, reply) {
  const all = plan.target.mode === 'all';
  return `<div class="sg-sure" role="group" aria-label="Confirm">
    <p><b>Send this to ${people(reply.count)} now?</b> This can't be undone.</p>
    ${all ? '<label class="ad-field">Type SEND to confirm<input data-type-send autocomplete="off" autocapitalize="characters" spellcheck="false"></label>' : ''}
    <div class="ad-actions"><button type="button" class="ad-btn ghost" data-no disabled>Not yet</button><button type="button" class="ad-btn primary" data-yes disabled>Yes, send to ${people(reply.count)}</button></div></div>`;
}

export function progressHtml(s) {
  const total = Number(s.total) || 0;
  const done = (Number(s.sent) || 0) + (Number(s.skipped) || 0) + (Number(s.failed) || 0);
  return `<h3>Sending…</h3><progress max="${total || 1}" value="${Math.min(done, total)}"></progress>
    <p class="ad-note">${n(done)} of ${n(total)} done. Keep this page open until it is finished.</p>`;
}

export function resultHtml(s, jobId) {
  const extra = [
    ...(s.skipped ? [`${people(s.skipped)} skipped`] : []),
    ...(s.pushed ? [`${people(s.pushed, 'phone notification')} sent`] : []),
  ];
  const lines = `<p class="sg-total"><b>${people(s.sent)}</b> got it</p>${extra.length ? `<ul>${extra.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}`;
  if (s.state !== 'failed') return `<h3>Sent</h3>${lines}<button type="button" class="ad-btn" data-another>Send another</button>`;
  return `<h3>It stopped before it was finished</h3>${lines}
    <p class="ad-note bad">${people(s.failed)} still waiting. Don't make a new send: tap Continue in a minute. Nobody gets it twice.</p>
    <div class="ad-actions"><button type="button" class="ad-btn primary" data-finish="${esc(jobId)}">Continue</button><button type="button" class="ad-btn" data-another>Close</button></div>`;
}

export const lostHtml = (text, jobId) => `<h3>Lost contact</h3><p class="ad-note bad">${esc(text)}</p>
  <p>The send was started but may not be finished. Don't make a new one: tap Continue when you are back online. Nobody gets it twice.</p>
  <div class="ad-actions"><button type="button" class="ad-btn primary" data-finish="${esc(jobId)}">Continue</button></div>`;

const STATES = { running: 'Not finished', done: 'Sent', failed: 'Stopped early' };
const when = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const friendly = (id) => KINDS.map((d) => nameOf(d.kind, id)).find((name) => name !== id) || id;
/** The server's gift line ("3 x mason_jar, hat_moon") with the names players see. */
const summary = (line) => (!line || line === 'message only' ? 'No gift' : String(line).split(', ').map((part) => {
  const [, count, id] = /^(\d+) x (\S+)$/.exec(part) || [];
  return id ? `${friendly(id)} ×${count}` : friendly(part);
}).join(', '));

export function historyHtml(list) {
  if (!list.length) return '<p class="ad-note">Nothing sent yet.</p>';
  return `<ul class="sg-history">${list.map((h) => `<li><b>${esc(h.title || 'Message from Studio H')}</b>
    <small>${when(Number(h.at) || 0)} · ${people(h.count)} · ${esc(STATES[h.state] || h.state || '')}</small><small>${esc(summary(h.rewardSummary))}</small>
    ${h.state === 'done' ? '' : `<button type="button" class="ad-btn small" data-finish="${esc(h.jobId)}">Continue</button>`}</li>`).join('')}</ul>`;
}
