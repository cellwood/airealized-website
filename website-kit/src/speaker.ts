// Version 3 of the person page (her scope note of November 20, 2026, "Person pages: scope and principles").
//
// The page is written for the event organizer: what someone can speak about, and the clips that show them doing
// it. It is one page for the public view and the organizer view. Its sections, in this order (her review of
// November 21, 2026 moved About and the speaker details up and renamed the last section):
//
//    1 the header        photo, name, title and company, location; beside them the speaking status,
//                        "Contact on LinkedIn" and the speaker kit, as badges of one size
//    2 About             the short bio, the current role, the two roles before it
//    3 Speaker details   their expertise in their own words, then how they take part, travel and languages as
//                        tags, beside About on a wide screen
//    4 Spoken at         the organizations where they have spoken, from one organization up: each by its logo, or
//                        by its name in a card when there is no logo
//    5 Speaks about      grouped by category, one block for each topic in the person's own order: one line,
//                        the best clip, small pictures of the related items, "See all N on this topic"
//    6 Signature talks   a title and one line, and the item chosen for it as a card, or a tile with the title
//    7 Other talks and content   what is shown nowhere above, under a heading for each kind; left off when
//                        nothing is left for it
//
// "Invite to speak" and its request form are part 2 and are not built.
//
// Kept on the record and not on this page: outcomes, team size, what people say, the full experience and
// education. The page asks for the display set person_speaker, which does not carry them.
//
// The cards, the ribbon and the list view are the timeline's and the hub's. The article is also marked "hub", so
// the hub's styles for the header, the sections and the cards apply.

import type { Item } from './parts.ts';
import { dateOf, esc, safeUrl, text, typeSign } from './parts.ts';
import type { Card, TimelineOptions } from './timeline.ts';
import { cardHtml, cardsOf, everyItem, storyHtml } from './timeline.ts';
import { AUDIENCE, articleCard, playsVideo, podcastCard } from './hub.ts';
import { inviteForm, inviteNote } from './invite.ts';
import type { Invite } from './invite.ts';

export type SpeakerOptions = TimelineOptions & {
  speakerKitHref?: string | null;
  logoSrc?: (logoId: string) => string | null;
  // Where the one line an organizer types under "Other" is sent (migration 0028). Only the public page of a site
  // is given it. Without it "Other" explains itself and sends nothing.
  otherAction?: string | null;
  // "Invite to speak" with its form (R79). Only a page that takes invitations is given it: then the header's way
  // to reach the person is the form, in place of the LinkedIn profile. A preview gives it with no address to send to.
  invite?: Invite | null;
  // What the professional sees in place of the form, on their preview link and their share link: her note, where
  // the public page would offer the form (decision 71). The caller says whether it would.
  inviteNote?: boolean;
  // A look she asked to see before anything changes (her note of December 4, 2026, 2:18 pm): each section of the
  // page as a block as wide as the window, white and pale gray in turn, with no tint behind a category. Only a
  // preview or a share link that asks for it gives it. It adds the class "sp-bands", and the stylesheet does the rest.
  sectionBands?: boolean;
};

export type SpeakerParts = {
  siteName: string;
  name: string;
  role: string; // "title, company"
  avatar: string; // the photo or the initials, already written
  paragraphs: string[]; // the short bio
  linkedin: string | null;
  fields: Record<string, unknown>;
  items: Item[];
  hidden?: string[];
  speaks?: unknown; // each topic with its category and its best clip, as the view tells it (migration 0025)
  // Which view of the page this is (migration 0026): 'public', 'event_organizer', 'both' for the one page that
  // serves the two for now, or 'private' on the professional's share link. The speaker kit and the speaker
  // details belong to the event organizer, so the public view has neither.
  view?: string | null;
  // What is a draft for review, by field key and by item id. Each such block is labeled "Draft".
  drafts?: { fields: string[]; items: string[] } | null;
  // Each organization's stored logo, by the organization's name in lower case (migration 0027).
  logos?: Record<string, { id?: string; width?: number; height?: number; site?: string }> | null;
  signatureItems?: Record<string, string> | null; // the item chosen for each signature talk, by its title in lower case
};

const DRAFT = '<span class="sp-draft">Draft</span>';

// The two states of the speaking status, as the page says them.
const STATUS: Record<string, string> = { open: 'Open to speaking invitations', not_taking: 'Not taking invitations right now' };
// The formats a person has spoken in, read from their part in each talk, in the order a request form lists them.
const FORMAT_OF: Record<string, string> = { keynote: 'Keynote', speaker: 'Presentation', presenter: 'Presentation', panelist: 'Panel', moderator: 'Moderator' };
const FORMAT_ORDER = ['Keynote', 'Presentation', 'Panel', 'Moderator', 'Workshop'];

const FORMATS: Record<string, string> = { in_person: 'In person', virtual: 'Virtual' };
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter((t): t is string => t !== null) : []);
const records = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value) ? value.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)) : [];
const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

const section = (id: string, heading: string, body: string, mark = ''): string => `<section class="hb-section" aria-labelledby="${id}"><h2 id="${id}">${esc(heading)}${mark}</h2>${body}</section>`;

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
// Whether an item carries a topic, itself or through its appearance. The item that only stands for an event has
// nothing to show under a topic, so it is left to the event's recordings.
const carries = (item: Item, topic: string): boolean =>
  item.kind !== 'event' && [...(item.topics ?? []), ...(item.appearance?.topics ?? [])].some((t) => same(t, topic));
const hasVideo = (item: Item): boolean => item.links.some((l) => /(?:youtube\.com|youtu\.be)\//.test(safeUrl(l.url) ?? ''));
const byNewest = (a: Item, b: Item): number => (dateOf(b) ?? '').localeCompare(dateOf(a) ?? '') || a.title.localeCompare(b.title);

type Speak = { topic: string; pitch: string | null; description: string | null; category: string | null; place: number | null; best: string | null };

// What the person speaks about, in their order. The view's list is used when the page was sent one. Without it
// (a draft on the share link) the detail itself gives the topics and the lines, with no category.
function speaksOf(parts: SpeakerParts): Speak[] {
  const told = new Map(records(parts.speaks).map((s) => [(text(s.topic) ?? '').toLowerCase(), s]));
  return records(parts.fields.speaks_about)
    .map((row) => {
      const topic = text(row.topic);
      if (!topic) return null;
      const more = told.get(topic.toLowerCase()) ?? {};
      // The list's own spelling of the topic, when the view told it (a draft may be typed in other capitals).
      return { topic: text(more.topic) ?? topic, pitch: text(row.pitch), description: text(more.description), category: text(more.category), place: typeof more.category_position === 'number' ? more.category_position : null, best: text(more.best_item_id) };
    })
    .filter((s): s is Speak => s !== null);
}

// The whole article of a person page in the version 3 layout.
export function speakerBody(parts: SpeakerParts, opts: SpeakerOptions): string {
  const f = parts.fields;
  const location = text(f.location);
  const draftFields = new Set(parts.drafts?.fields ?? []);
  const draftItems = new Set(parts.drafts?.items ?? []);
  const draft = (...keys: string[]): string => (keys.some((k) => draftFields.has(k)) ? ` ${DRAFT}` : '');
  const status = text(f.speaking_status);
  const taking = status !== 'not_taking';
  const forOrganizer = parts.view !== 'public';
  const kit = forOrganizer ? safeUrl(opts.speakerKitHref) : null;
  // The logo the Platform holds for an organization, where the page was told how to load one. The address is the
  // caller's own, as a picture's is: a path on the server that shows the page.
  const logoSrcOf = (name: string): { src: string; width?: number; height?: number; site: string | null } | null => {
    const logo = parts.logos?.[name.trim().replace(/\s+/g, ' ').toLowerCase()];
    const src = logo?.id ? (opts.logoSrc?.(logo.id) ?? null) : null;
    // The organization's own site, when the Platform was told it (migration 0038): only an ordinary https address.
    const site = typeof logo?.site === 'string' && /^https:\/\//i.test(logo.site) ? safeUrl(logo.site) : null;
    return logo && src ? { src, width: logo.width, height: logo.height, site } : null;
  };
  // An event's audience, on the date line of each of its cards: the range the view gives for the event (migration
  // 0030), or the range of the event's kind where the view gives none yet.
  const audienceOf = (card: Card): string | null => {
    const a = (card.own ?? card.items[0])?.appearance;
    if (!a || a.kind !== 'event') return null;
    const low = Number(a.audience?.low);
    const high = Number(a.audience?.high);
    if (Number.isInteger(low) && Number.isInteger(high) && low > 0 && high >= low) return `${low} to ${high} people`;
    return a.audience === undefined && AUDIENCE[a.event_type ?? ''] ? `${AUDIENCE[a.event_type ?? '']} people` : null;
  };
  const cardOpts: SpeakerOptions = {
    ...opts,
    dateWithYear: true,
    cardNote: audienceOf,
    // A card with no picture of its own shows the logo of the organization it is from (her review of November 21,
    // 2026): an outside item its organization's, and the site's own work the site's.
    logoFor: (item) => logoSrcOf(text(item.outside?.organization) ?? parts.siteName)?.src ?? null,
  };
  // Each card, list view and ribbon on the page has its own number.
  let n = 0;
  const plainCard = (card: Card): string => {
    // An outside podcast with a video and no audio file is drawn as a card that plays the video (migration 0041).
    if (card.kind === 'episode' && !playsVideo(card)) return podcastCard(card, cardOpts);
    const item = card.own ?? card.items[0];
    if (card.kind === 'article' && item) return articleCard(item, cardOpts);
    n += 1;
    return cardHtml(card, n, cardOpts);
  };
  // A card that holds a draft item says so, at its top.
  const cardOf = (card: Card): string => {
    const html = plainCard(card);
    return everyItem(card).some((item) => draftItems.has(item.item_id)) ? html.replace(/^<li([^>]*)>/, `<li$1>${DRAFT}`) : html;
  };

  // 1. The header. Until the request form is built, the way to reach the person is their LinkedIn profile. The
  // status and the buttons are badges of one size and style, beside the name on a wide screen and under it on a
  // phone. "Contact on LinkedIn" stays while the person takes no invitations (her review of November 21, 2026).
  // The form is offered only while the status says the person is open to invitations (decisions 29 and 30).
  // Only an ordinary web address is a place to send the form to. A preview gives none, and shows the form with its button off.
  const inviteAt = opts.invite && opts.invite.action !== null ? safeUrl(opts.invite.action) : null;
  const invite: Invite | null = !opts.invite || status !== 'open' ? null : opts.invite.action === null ? opts.invite : inviteAt ? { ...opts.invite, action: inviteAt } : null;
  // The professional's own views have no form. Where the public page would offer one, they have her note in its
  // place, and the header's badge leads to the note as it will lead to the form.
  const noting = invite === null && opts.inviteNote === true && status === 'open';
  const inviting = invite !== null || noting;
  const actions = [
    status && STATUS[status] ? `<p class="sp-status ${taking ? 'sp-open' : 'sp-closed'}">${esc(STATUS[status])}</p>${draft('speaking_status')}` : '',
    inviting ? '<a class="sp-badge sp-badge-invite" href="#invite">Invite to speak</a>' : parts.linkedin ? `<a class="sp-badge" href="${esc(parts.linkedin)}" rel="me">Contact on LinkedIn</a>` : '',
    kit ? `<a class="sp-badge hb-kit-button" href="${esc(kit)}" download>Speaker kit</a>` : '',
  ].filter((x) => x !== '');
  const header = `<header class="person-header">
${parts.avatar}
<div class="person-intro">
<h1>${esc(parts.name)}</h1>
${parts.role ? `<p class="role-line">${esc(parts.role)}</p>` : ''}
${location ? `<p class="hb-location">${esc(location)}${draft('location')}</p>` : ''}
</div>
${actions.length ? `<div class="sp-actions">${actions.join('')}</div>` : ''}
</header>`;

  const off = new Set(parts.hidden ?? []);
  const sections: string[] = [];
  // The details each section is drawn from: a section drawn from a draft says so beside its heading.
  const DRAWN_FROM: Record<string, string[]> = { speaks: ['speaks_about'], talks: ['signature_talks'], about: ['roles', 'bio_long'], details: ['practical'], recognition: ['recognition'] };
  const add = (id: string, heading: string, content: string): void => {
    if (!off.has(id)) sections.push(section(id, heading, content, draft(...(DRAWN_FROM[id] ?? []))));
  };

  // An article attached to a podcast episode is an article card of its own (her later list, item 9).
  const cardsFor = (items: Item[]): Card[] => cardsOf(items, { articlesApart: true });
  const cards = cardsFor(parts.items);
  const speaking = cards.filter((card) => card.kind === 'event');

  // 2. About: the long bio when the professional has one, otherwise the short bio, then the current role and the
  // two roles before it (R65 as she approved it on November 24, 2026, item 8 of her later list). A long bio that is
  // still a draft reaches only the share link, like any draft. About and the speaker details sit right under the
  // header, above "Spoken at" (her review of November 21, 2026).
  const longBio = text(f.bio_long);
  // A bio keeps its paragraphs: a blank line starts a new one.
  const bio = longBio ? longBio.split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x !== '') : parts.paragraphs;
  const roles = records(f.roles)
    .map((r) => ({ organization: text(r.organization), title: text(r.title), years: text(r.years) }))
    .filter((r) => r.organization !== null || r.title !== null);
  const current = (r: { organization: string | null; years: string | null }): boolean =>
    /to present$/.test(r.years ?? '') || (r.organization !== null && parts.role.toLowerCase().includes(r.organization.toLowerCase()));
  const before = roles.filter((r) => !current(r)).slice(0, 2).map((r) => [r.title, r.organization].filter((x) => x !== null).join(', '));
  const about = [
    ...bio.map((x) => `<p class="bio">${esc(x)}</p>`),
    parts.role || before.length
      ? `<dl class="hb-glance">${parts.role ? `<div><dt>Current role</dt><dd>${esc(parts.role)}</dd></div>` : ''}${before.length ? `<div><dt>Before that</dt><dd>${esc(before.join('; '))}</dd></div>` : ''}</dl>`
      : '',
  ].filter((x) => x !== '');
  const top = sections.length;
  if (bio.length || before.length) add('about', 'About', about.join(''));

  // 3. Speaker details, for an organizer: how they take part, travel and languages, each value a tag on one line.
  // The audience of an event is on that event's cards, not here (her review of November 21, 2026).
  const practical = record(f.practical);
  const formats = strings(practical.formats).map((x) => FORMATS[x]).filter((x): x is string => x !== undefined);
  const spokenAs = new Set<string>();
  for (const card of speaking) {
    for (const item of everyItem(card)) {
      for (const r of [item.role, ...(item.roles ?? [])]) if (FORMAT_OF[r]) spokenAs.add(FORMAT_OF[r] as string);
      if (item.appearance?.event_type === 'workshop') spokenAs.add('Workshop');
    }
  }
  const travel = text(practical.travel);
  const details = ([
    ['Formats', FORMAT_ORDER.filter((x) => spokenAs.has(x))],
    ['Takes part', formats],
    ['Travel', travel ? [travel] : []],
    // A language is shown as it was typed, so a level in parentheses shows with it: "German (elementary)".
    ['Languages', strings(practical.languages)],
  ] as Array<[string, string[]]>).filter((d) => d[1].length > 0);
  // Their expertise in their own words, one line for each (her note of December 16, 2026, decision 67). Before
  // that the lines were kept on the record and off this page. A page is given only what the professional wrote or
  // approved: a draft reaches the share link alone, like any draft. The lines are sentences, so each is a line of
  // text and not a tag.
  const expertise = strings(f.expertise);
  // The speaker details are the event organizer's. They stay while the person takes no invitations: that status
  // leaves off the "Invite to speak" form and nothing else (her answer of November 24, 2026, decision 36).
  if ((details.length || expertise.length) && forOrganizer) {
    const shown: Array<[string, string[]]> = [...(location ? [['Based in', [location]] as [string, string[]]] : []), ...details];
    const own = expertise.length ? `<div><dt>Expertise</dt><dd><ul class="sp-lines">${expertise.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd></div>` : '';
    add('details', 'Speaker details', `<dl class="hb-details sp-details">${own}${shown.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd><ul class="sp-tags">${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd></div>`).join('')}</dl>`);
  }
  // About on the left and the speaker details on the right, on a screen wide enough for both.
  if (sections.length - top === 2) sections.splice(top, 2, `<div class="sp-top">\n${sections[top]}\n${sections[top + 1]}\n</div>`);

  // 4. Spoken at: each organization once, the newest first. One organization is enough for the section (her note
  // of December 17, 2026, decision 68). Before that it showed from two organizations up. An organization
  // shows its logo, when the Platform holds one and the page was told where to load it, and its name in a card
  // otherwise. A logo links to the organization's site when the Platform was told the address (item 5 of her
  // later list, migration 0038).
  // No name is written under a logo (her note of December 21, 2026, decision 69): a logo that is the name itself
  // read twice. Before that every logo had its organization's name under it.
  const logoOf = (name: string): { img: string; site: string | null } | null => {
    const logo = logoSrcOf(name);
    if (!logo) return null;
    const size = logo.width && logo.height ? ` width="${Math.round(logo.width)}" height="${Math.round(logo.height)}"` : '';
    // The picture now stands for the name, so the name is its text: a screen reader says it, and it shows where
    // the picture does not load.
    return { img: `<img class="sp-logo" src="${esc(logo.src)}" alt="${esc(name)}"${size} loading="lazy">`, site: logo.site };
  };
  const organizations = [...new Set(speaking.map((card) => text((card.own ?? card.items[0])?.outside?.organization) ?? parts.siteName))];
  if (organizations.length >= 1) add('spoken', 'Spoken at', `<ul class="sp-orgs">${organizations.map((o) => { const logo = logoOf(o); return logo ? (logo.site ? `<li><a class="sp-org-link" href="${esc(logo.site)}">${logo.img}</a></li>` : `<li>${logo.img}</li>`) : `<li class="sp-org-plain"><span class="sp-org-name">${esc(o)}</span></li>`; }).join('')}</ul>`);

  // What the sections above the last one show: the last section leaves all of it out, and is left off when
  // nothing remains (her review of December 10, 2026: "'Other' leaves out every item shown anywhere above (best
  // clips, the small pictures and the signature talks' items), and leave the section off when nothing is left").
  // Until then only a topic's best clip and a signature talk's item were left out, so every other item of a
  // topic showed twice. Every item of a topic is shown under that topic: the best clip as a card, up to five
  // more as the small pictures, and all of them in "See all N on this topic" and in the ribbon. So every item
  // that carries a topic of the page is left out, also one past the fifth small picture.
  const shownAbove = new Set<string>();
  const speaks = speaksOf(parts);
  const itemsOn = (topic: string): Item[] => parts.items.filter((item) => carries(item, topic)).sort(byNewest);
  if (!off.has('speaks')) for (const s of speaks) for (const item of itemsOn(s.topic)) shownAbove.add(item.item_id);
  // The signature talks, and the item chosen for each on this page (migration 0030).
  const talks = records(f.signature_talks).map((t) => ({ title: text(t.title), description: text(t.description) })).filter((t): t is { title: string; description: string | null } => t.title !== null);
  const chosen = (title: string): Item | null => {
    const id = parts.signatureItems?.[title.trim().replace(/\s+/g, ' ').toLowerCase()];
    return (id && parts.items.find((item) => item.item_id === id && item.kind !== 'event')) || null;
  };
  if (!off.has('talks')) for (const t of talks) { const item = chosen(t.title); if (item) shownAbove.add(item.item_id); }
  // What is left for the last section. An event whose every recording and article is shown above is not listed
  // again as a bare event.
  const others = shownAbove.size === 0
    ? cards
    : cardsFor(parts.items.filter((item) => !shownAbove.has(item.item_id))).filter((card) => {
        if (card.kind !== 'event' || card.items.length > 0 || !card.own) return true;
        const whole = cards.find((c) => c.kind === 'event' && c.own?.item_id === card.own?.item_id);
        return !whole || whole.items.length === 0;
      });
  const hasOthers = others.length > 0 && !off.has('everything');

  // 5. Speaks about: the person's topics in their order, under each topic's category. The category of the first
  // topic comes first.
  if (speaks.length) {
    const groups: Array<{ category: string | null; topics: Speak[] }> = [];
    for (const s of speaks) {
      const group = groups.find((g) => g.category === s.category);
      if (group) group.topics.push(s);
      else groups.push({ category: s.category, topics: [s] });
    }
    const block = (s: Speak): string => {
      const all = itemsOn(s.topic);
      // The best clip is the one chosen for this page. With none chosen it is the newest recording.
      const best = all.find((item) => item.item_id === s.best) ?? all.find(hasVideo) ?? all[0] ?? null;
      const rest = all.filter((item) => item !== best);
      const [bestCard] = best ? cardsFor([best]) : [];
      let more = '';
      if (best && rest.length) {
        n += 1;
        const story = storyHtml({ kind: 'event', label: s.topic, title: s.topic, date: null, own: null, items: [best, ...rest], solo: false }, n, cardOpts);
        const minis = rest.slice(0, 5).map((item, i) => {
          const src = opts.pictureSrc(item);
          return src ? `<img class="tl-mini" data-at="${i + 1}" src="${esc(src)}" alt="" loading="lazy">` : `<span class="tl-mini" data-at="${i + 1}"></span>`;
        });
        // The small pictures in a row: each opens the ribbon at its item. Under them, "See all N on this topic"
        // opens the list of the items, where each item has a button that opens the ribbon there (her review of
        // November 21, 2026). Without the script both open the list.
        more = `<button type="button" class="tl-open sp-minis-open" ${story.open} aria-label="${esc(`Play the other items on ${s.topic}`)}"><span class="sp-minis">${minis.join('')}</span></button>
<button type="button" class="sp-all" popovertarget="tl-${n}">See all ${all.length} on this topic</button>
${story.dialogs}`;
      }
      return `<div class="sp-topic" data-t="${speaks.indexOf(s) + 1}">
<h4>${esc(s.topic)}</h4>
<p class="sp-pitch">${s.pitch ? esc(s.pitch) : ''}</p>
<ul class="hb-cards sp-best">${bestCard ? cardOf(bestCard) : ''}</ul>
<div class="sp-more">${more}</div>
</div>`;
    };
    // "What is your event about?" One choice for each topic, "All topics" and "Other". Each is the label of a
    // hidden choice, so choosing works with a keyboard and without a script, and the stylesheet shows the chosen
    // topic's block alone. Choosing reaches nobody. Under "Other" an organizer types one line, which is the only
    // thing the page ever sends. Its note points to "Other talks and content" only while the page has that section.
    const otherAction = safeUrl(opts.otherAction);
    const pointer = hasOthers ? ' "Other talks and content", below, has the rest of the work on this page.' : '';
    const other = otherAction
      ? `<form method="post" action="${esc(otherAction)}" class="sp-other-form"><label for="sp-line">Describe your event in one line. Please leave out names and contact details.</label> <input id="sp-line" name="line" type="text" maxlength="200" required> <input class="tl-sr" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"> <button class="button">Send</button></form>
<p class="sp-other-note">Only this one line is sent and kept, with the page it was sent from. No name and no email address are kept.${pointer}</p>`
      : `<p class="sp-other-note">On the public page an event organizer types one line about their event here.${pointer}</p>`;
    const chooser = `<p class="sp-ask" id="sp-ask">What is your event about?</p>
<input class="tl-f sp-pick sp-pick-0" type="radio" name="sp-pick" id="sp-pick-0" checked>
${speaks.map((_, i) => `<input class="tl-f sp-pick sp-pick-${i + 1}" type="radio" name="sp-pick" id="sp-pick-${i + 1}">`).join('\n')}
<input class="tl-f sp-pick sp-pick-other" type="radio" name="sp-pick" id="sp-pick-other">
<div class="tl-chips sp-chips" role="group" aria-labelledby="sp-ask"><label for="sp-pick-0">All topics</label>${speaks.map((s, i) => `<label for="sp-pick-${i + 1}">${esc(s.topic)}</label>`).join('')}<label for="sp-pick-other">Other</label></div>
<div class="sp-other">${other}</div>`;
    add(
      'speaks',
      'Speaks about',
      `<div class="sp-choose">${chooser}
<div class="sp-groups">${groups.map((g, i) => `<div class="sp-category ${((g.topics[0]?.place ?? i + 1) % 2 === 1) ? 'sp-tint-a' : 'sp-tint-b'}">${g.category ? `<h3>${esc(g.category)}</h3>` : ''}<div class="sp-topics">${g.topics.map(block).join('\n')}</div></div>`).join('\n')}</div></div>`,
    );
  }

  // 6. Signature talks: sessions they can give again. Each is a block like a topic's: its title, its line, and the
  // item chosen for it on this page (migration 0030) as a card in the style of a best clip. A recording plays;
  // an article or an outside item leads to where it is. A talk with no item shows a colored tile with its title
  // in type (her review of November 21, 2026).
  if (talks.length) {
    const blocks = talks.map((t) => {
      const item = chosen(t.title);
      const [card] = item ? cardsFor([item]) : [];
      return `<div class="sp-topic sp-sig">
<h3>${esc(t.title)}</h3>
<p class="sp-pitch">${t.description ? esc(t.description) : ''}</p>
<ul class="hb-cards sp-best">${card ? cardOf(card) : `<li class="sp-tile" aria-hidden="true"><span>${esc(t.title)}</span></li>`}</ul>
<div class="sp-more"></div>
</div>`;
    });
    add('talks', 'Signature talks', `<div class="sp-topics sp-sigs">${blocks.join('\n')}</div>`);
  }

  // Recognition, after the signature talks: what the professional lists, such as patents and publications, each
  // line as typed, with no links for now (R65 as she approved it on November 24, 2026, item 11 of her later list).
  const recognition = records(f.recognition)
    .map((r) => ({ what: text(r.title), issuer: text(r.issuer), year: text(r.year), rest: [text(r.issuer), text(r.year)].filter((x): x is string => x !== null) }))
    .filter((r): r is { what: string; issuer: string | null; year: string | null; rest: string[] } => r.what !== null);
  // As compact cards, on every page (spec decision 55: she approved them on December 3, 2026 at 9:06 pm, "as shown
  // on" the professional's "preview. Apply to every person page."). At 5:26 pm, from his review of his page: the
  // section "looks flat next to the video and podcast items". At 6:00 pm, after seeing each line as a card with a
  // picture: "the large empty picture with a medal looks like a missing image and suits a patent poorly. Make
  // recognition cards compact, with no picture area: a type icon (a document for a patent, a ribbon for an
  // award), the title, the issuer or patent number, and the year." Each line is a small card: the sign, the title,
  // and under it the second part as typed and the year. A card is not a link and opens nothing: each line is still
  // as typed, with no links (R65 as she approved it on November 24, 2026).
  // A line is a patent when its title or its second part has the word "patent", or its second part reads as a
  // patent number: two capital letters and then digits, as in "US 10,123,456 B2". Any other line is an award.
  const PATENT_NUMBER = /^[A-Z]{2}\s?\d[\d,./\s]*\d(?:\s?[A-Z]\d?)?$/;
  const isPatent = (r: { what: string; issuer: string | null }): boolean =>
    /\bpatent/i.test(r.what) || (r.issuer !== null && (/\bpatent/i.test(r.issuer) || PATENT_NUMBER.test(r.issuer.trim())));
  const recognitionCard = (r: { what: string; issuer: string | null; rest: string[] }): string => {
    const kind = isPatent(r) ? 'patent' : 'award';
    return `<li class="sp-rec k-${kind}">${typeSign(kind, kind === 'patent' ? 'Patent' : 'Award')}<span class="sp-rec-text"><b class="sp-rec-title">${esc(r.what)}</b>${r.rest.length ? `<span class="sp-rec-rest">${r.rest.map((x) => esc(x)).join(' <span aria-hidden="true">\u00b7</span> ')}</span>` : ''}</span></li>`;
  };
  if (recognition.length) {
    add('recognition', 'Recognition', `<ul class="sp-recs">\n${recognition.map(recognitionCard).join('\n')}\n</ul>`);
  }

  // 7. Other talks and content: every card of an item that is shown nowhere above (see `shownAbove`). It is laid
  // out like the topics: a heading for each kind (podcasts, talks, articles), the cards three across, newest
  // first, on a neutral band, and it is open (her reviews of November 21, 2026). With nothing left the page has
  // no such section.
  if (hasOthers) {
    const kinds: Array<[string, Card[]]> = [
      ['Podcasts', others.filter((card) => card.kind === 'episode')],
      ['Talks', others.filter((card) => card.kind !== 'episode' && card.kind !== 'article')],
      ['Articles', others.filter((card) => card.kind === 'article')],
    ];
    sections.push(`<section class="hb-section sp-everything" aria-labelledby="everything"><h2 id="everything">Other talks and content</h2>
<div class="sp-kinds">
${kinds.filter(([, list]) => list.length > 0).map(([name, list]) => `<div class="sp-kind"><h3>${name}</h3>\n<ul class="hb-cards sp-grid${name === 'Podcasts' ? ' sp-pods' : ''}">\n${list.map(cardOf).join('\n')}\n</ul></div>`).join('\n')}
</div></section>`);
  }

  return inNewWindow(`<article class="person hub speaker${opts.sectionBands ? ' sp-bands' : ''}">
${header}
${sections.length ? `<div class="person-body">\n${sections.join('\n')}\n</div>` : ''}
${invite ? inviteForm(parts.name, invite) : noting ? inviteNote() : ''}
</article>`);
}

// Every link in the body of the page opens in a new window, so the visitor keeps the page (her later list, item 6,
// and her answer of November 24, 2026). Not changed: a link to a place on the page itself ("Invite to speak",
// "Close this form"), a download (the speaker kit), and a link that already says where it opens. The site's menu
// and footer are outside the body. A button that opens a popup is not a link. Every value in the markup is
// escaped, so a tag ends at its first ">".
export function inNewWindow(html: string): string {
  return html.replace(/<a ([^>]*)>/g, (tag: string, attrs: string) => {
    if (!/(?:^|\s)href="(?!#)/.test(attrs) || /(?:^|\s)(?:download|target=)/.test(attrs)) return tag;
    const rel = /(?:^|\s)rel="([^"]*)"/.exec(attrs);
    if (!rel) return `<a ${attrs} target="_blank" rel="noopener">`;
    const words = [...new Set([...(rel[1] as string).split(/\s+/).filter((w) => w !== ''), 'noopener'])].join(' ');
    return `<a ${attrs.replace(/((?:^|\s)rel=")[^"]*"/, (_all: string, before: string) => `${before}${words}"`)} target="_blank">`;
  });
}
