// "Invite to speak": the form an event organizer fills in on version 3 of a person page (R33, R79, decisions 29,
// 30 and 32). The site's public build shows it on a page that takes invitations, and the browser sends it straight
// to the Platform's reader. The site keeps no copy.
// The form is the last thing on the page, after "Other talks and content", and is closed until a visitor opens it
// (her note of December 22, 2026, decision 71; until then it opened right under the header). The badge in the
// header is a link to it, and the page's script opens it when the link is followed. With no script the link still
// goes to the form, and the visitor opens it there.
// A preview shows the same form with its button off, so it can be reviewed, and sends nothing.
// What the professional sees, on their preview link and their share link, has no form: a note stands in its place.
import { esc } from './parts.ts';

export type Invite = {
  action: string | null; // where the form is sent, or null in a preview
  privacyPolicyUrl?: string | null;
  // How the form speaks of the professional after the heading: their greeting name (migration 0035). Without one
  // it is the first word of their name, which is what a greeting name starts as.
  greeting?: string | null;
};

// Her wording for the box (R33). It named AI Realized until November 24, 2026 (decision 36): the form says "we".
export const KEEP_INFORMED = 'Keep me informed about our events and speaker services.';

// The time zones the form offers, as the words that are kept: the four of the contiguous United States first, in
// her order, then the zones organizers most often work in (her item 11 of November 24, 2026).
export const TIME_ZONES: Array<[string, string[]]> = [
  ['United States', ['Pacific Time', 'Mountain Time', 'Central Time', 'Eastern Time', 'Alaska Time', 'Hawaii Time']],
  ['Other time zones', [
    'Atlantic Time (Canada)', 'Brasilia Time', 'UTC', 'UK Time (London)', 'Central European Time', 'Eastern European Time', 'Gulf Time (Dubai)',
    'India Time', 'Singapore Time', 'China Time', 'Japan Time', 'Australian Eastern Time (Sydney)', 'New Zealand Time',
  ]],
];
// The session lengths the form offers, as the words that are kept (migration 0063). "Other" opens a box for the
// organizer's own words.
export const SESSION_LENGTHS = ['15 minutes', '30 minutes', '45 minutes', '60 minutes'];
// How an event is held. "Hybrid" is in person and virtual at once (her item 10).
export const ATTENDANCE: Array<[string, string]> = [['in_person', 'In person'], ['virtual', 'Virtual'], ['hybrid', 'Hybrid']];

const text = (id: string, name: string, label: string, o: { required?: boolean; optional?: boolean; max: number; type?: string; hint?: string; autocomplete?: string }): string =>
  `<p class="sp-f"><label for="${id}">${esc(label)}${o.optional ? ' <span class="sp-opt">(optional)</span>' : ''}</label>` +
  `<input id="${id}" name="${name}" type="${o.type ?? 'text'}" maxlength="${o.max}"${o.required ? ' required' : ''}${o.autocomplete ? ` autocomplete="${o.autocomplete}"` : ''}${o.hint ? ` aria-describedby="${id}-h"` : ''}>` +
  `${o.hint ? `<span class="sp-hint" id="${id}-h">${esc(o.hint)}</span>` : ''}</p>`;
const date = (id: string, name: string, label: string, required: boolean): string =>
  `<p class="sp-f"><label for="${id}">${esc(label)}${required ? '' : ' <span class="sp-opt">(optional)</span>'}</label><input id="${id}" name="${name}" type="date"${required ? ' required' : ''}></p>`;
const radios = (name: string, legend: string, choices: Array<[string, string]>, extra = ''): string =>
  `<fieldset class="sp-three${extra}"><legend>${esc(legend)}</legend>` +
  choices.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" required> ${l}</label>`).join(' ') +
  '</fieldset>';
const THREE: Array<[string, string]> = [['yes', 'Yes'], ['none', 'None'], ['to_discuss', 'To discuss']];

// The form in her order of November 24, 2026 (items 9 to 11 of her message of 12:53 pm). It does not name the
// site: it says "we". The venue shows for an event held in person or both ways (the city always, since migration 0063), and the moderator's
// name for a panel, by the stylesheet alone: a browser that cannot do that shows them always.
export function inviteForm(name: string, invite: Invite): string {
  const live = invite.action !== null;
  const who = (invite.greeting ?? '').trim() || (name.trim().split(/\s+/)[0] ?? name);
  return `<details id="invite" class="sp-invite${live ? '' : ' sp-invite-preview'}">
<summary><h2 id="sp-invite-h">Invite ${esc(name)} to speak</h2></summary>
${live ? '' : '<p class="sp-invite-note"><strong>Preview.</strong> The public page shows this form once the form is on for the site and an address is set on the record. Nothing is sent from a preview.</p>'}
<p>Submit your event details and we'll forward your full submission, including your email address, to ${esc(who)}, so ${esc(who)} can reply to you directly.</p>
<form method="post"${live ? ` action="${esc(invite.action as string)}"` : ''}>
<fieldset><legend>The event</legend>
${text('iv-event', 'event_name', 'Event name', { required: true, max: 200 })}
${text('iv-about', 'event_description', 'Describe the event in one sentence', { required: true, max: 300 })}
${text('iv-topic', 'topic', 'Topic', { required: true, max: 200 })}
${text('iv-link', 'event_link', 'Event link', { required: true, max: 600, type: 'url', hint: 'It starts with https://' })}
${radios('attendance', 'How is the event held?', ATTENDANCE, ' sp-mode')}
<div class="sp-where">
${text('iv-venue', 'venue', 'Venue', { optional: true, max: 160, hint: 'For example, Javits Center or the Hyatt Regency' })}
</div>
${text('iv-city', 'city', 'City', { required: true, max: 120, hint: 'For a virtual event too, for the time zone' })}
${date('iv-date', 'event_date', 'Date', true)}
${text('iv-time', 'presentation_time', 'Presentation time', { optional: true, max: 40, hint: 'For example, 2:30 pm' })}
<p class="sp-f"><label for="iv-zone">Time zone</label><select id="iv-zone" name="time_zone" required><option value="">Choose one</option>${TIME_ZONES.map(([group, zones]) => `<optgroup label="${esc(group)}">${zones.map((z) => `<option>${esc(z)}</option>`).join('')}</optgroup>`).join('')}</select></p>
<p class="sp-f"><label for="iv-length">Session length <span class="sp-opt">(optional)</span></label><select id="iv-length" name="session_length"><option value="">Choose one</option>${SESSION_LENGTHS.map((l) => `<option>${esc(l)}</option>`).join('')}<option value="other">Other</option></select></p>
<div class="sp-len-other">
${text('iv-length-other', 'session_length_other', 'Other session length', { optional: true, max: 60 })}
</div>
<p class="sp-f"><label for="iv-format">Format</label><select id="iv-format" name="format" required><option value="">Choose one</option><option value="keynote">Keynote</option><option value="presentation">Presentation</option><option value="panel">Panel</option><option value="moderator">Moderator</option><option value="workshop">Workshop</option></select></p>
<div class="sp-mod">
${text('iv-moderator', 'moderator_name', 'The moderator\'s name', { optional: true, max: 120 })}
</div>
${text('iv-size', 'audience_size', 'Audience size', { required: true, max: 60, hint: 'For example, about 200' })}
${text('iv-who', 'audience_who', 'Attendee profile', { optional: true, max: 200, hint: 'For example, engineering leaders at software companies' })}
${radios('honorarium', 'Is there an honorarium?', THREE)}
${radios('travel_covered', 'Is travel covered?', THREE)}
${date('iv-by', 'answer_by', 'Date you need an answer by', true)}
</fieldset>
<fieldset><legend>You</legend>
${text('iv-name', 'organizer_name', 'Your name', { required: true, max: 120, autocomplete: 'name' })}
${text('iv-org', 'organizer_organization', 'Your organization', { required: true, max: 160, autocomplete: 'organization' })}
${text('iv-email', 'organizer_email', 'Your email address', { required: true, max: 254, type: 'email', autocomplete: 'email' })}
<p class="sp-f sp-check"><label><input type="checkbox" name="keep_informed" value="true"> ${esc(KEEP_INFORMED)}</label></p>
</fieldset>
<input class="tl-sr" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="sp-invite-send"><button class="button"${live ? '' : ' disabled'}>Send the invitation</button> <a href="#invite" data-invite-close>Close this form</a></p>
<p class="sp-invite-small">Each submission is screened for spam and then forwarded to the speaker. If the speaker is interested, we introduce you both by email. If the speaker declines, you will receive a short note to let you know.${invite.privacyPolicyUrl ? ` <a href="${esc(invite.privacyPolicyUrl)}">Privacy policy</a>` : ''}</p>
</form>
</details>`;
}

// Her words of December 22, 2026 for what the professional sees where organizers will see the form.
export const INVITE_NOTE = 'Event organizers will see a short form here to invite you. Invitations are screened for spam and sent to the address you gave us, which is never shown.';

// The note in place of the form, on a preview link and a share link. It has the form's place and its anchor, so the
// header's "Invite to speak" leads to it.
export function inviteNote(): string {
  return `<aside id="invite" class="sp-invite-here" aria-label="Invite to speak"><p>${esc(INVITE_NOTE)}</p></aside>`;
}
