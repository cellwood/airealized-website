// Turns what the API returned into the pages of the website: a person page, the list of people, and a sitemap.
// Pure functions with no network and no files, so every rule here is tested directly.
// A page shows what the API returned and nothing else. The structured data goes into the page unchanged.

import { frameClasses } from './frame.ts';
import { dateOf, esc, longDate, player, plays, roleText, safeUrl, sourceName, text, KIND } from './parts.ts';
import type { Item } from './parts.ts';
import { hubBody } from './hub.ts';
import { speakerBody } from './speaker.ts';
import { timelineHtml } from './timeline.ts';

export { esc, safeUrl } from './parts.ts';
export type { Appearance, Item } from './parts.ts';

// `hidden_sections` and `featured` are the page's own choices for this person, as the permission layer returns
// them (migration 0021): the sections left off the page, and the item pinned as Featured.
// `speaks` is what the person speaks about as the view tells it: each topic with its category and its best clip
// (migration 0025).
export type Person = { slug: string; fields: Record<string, unknown>; items?: Item[]; hidden_sections?: string[]; featured?: { item_id?: string } | null; speaks?: unknown; page_view?: string | null;
  // The details (by field key) and the items (by id) that are drafts for review. Only a share link and the
  // administrator's preview of version 3 give them, and version 3 labels each one "Draft".
  drafts?: { fields: string[]; items: string[] } | null;
  // The stored logo of each organization the page's items come from, by the organization's name in lower case.
  logos?: Record<string, { id?: string; width?: number; height?: number; site?: string }> | null;
  // The item chosen for each signature talk, by the talk's title in lower case (migration 0030).
  signature_items?: Record<string, string> | null;
};

export type SiteConfig = {
  siteName: string; // "AI Realized"
  siteBaseUrl: string; // "https://airealized.org", no trailing slash
  peoplePath: string; // "/people": a person page is at {siteBaseUrl}{peoplePath}/{address}/
  privacyPolicyUrl: string;
  stylesheetHref?: string; // defaults to the kit's own stylesheet beside the list page
  homeUrl?: string; // where the site's name in the header leads. Defaults to the site's own front page.
  footer?: { heading: string; text: string; links: Array<{ label: string; url: string }> }; // the site's invitation to join
  // The list page's heading, the line under it, and the word of the link to the list in every page's header.
  // Without it the heading and the link are "People".
  list?: { heading: string; line?: string; link?: string };
};

// How a person page lays out the work, and where it finds what the layout needs.
//   timeline  one card for each appearance under year bands (timeline.ts). A picture is the Platform's own copy,
//             at the address pictureSrc gives, and the page loads the kit's script. The layout in use.
//   list      every item in a list of cards and rows, newest first. A video's picture comes from YouTube. The
//             layout in use until November 18, 2026, kept for a build that asks for it (PEOPLE_LAYOUT=list).
//   hub       version 2 of the page (hub.ts): fixed sections for each kind of work and for what the person
//             supplies about themselves, with the timeline's cards. Shown only where a preview asks for it,
//             until Christina approves it.
//   speaker   version 3 of the page (speaker.ts): what the person speaks about, topic by topic, for an event
//             organizer. Shown only in the administrator's preview of version 3 until it is approved.
export type Layout = 'list' | 'timeline' | 'hub' | 'speaker';
// The layout every page uses unless it is told otherwise: the public site, the preview in a professional's note
// and the administrator's preview together. Christina switched everyone to the timeline on November 18, 2026.
export const DEFAULT_LAYOUT: Layout = 'timeline';
export type PageOptions = {
  layout?: Layout;
  pictureSrc?: (item: Item) => string | null;
  // Where the page loads an organization's logo from, by the logo's id. Without it "Spoken at" shows names.
  logoSrc?: (logoId: string) => string | null;
  // Where version 3 sends the one line an organizer types under "Other". Only a site's public build gives it.
  otherAction?: string | null;
  // "Invite to speak" with its form, on a page that takes invitations: where the form is sent, or null as the
  // address in a preview, which shows the form and sends nothing. Left out, the page has "Contact on LinkedIn".
  invite?: { action: string | null; greeting?: string | null } | null;
  // On a preview link and a share link: her note where the public page would offer the form (decision 71).
  inviteNote?: boolean;
  // Version 3 with each section as a block as wide as the window, white and pale gray in turn. A look she asked
  // to see first (December 4, 2026): only a preview or a share link that asks for it gives it.
  sectionBands?: boolean;
  scriptHref?: string; // defaults to the kit's own script beside the list page
  // Where a recording's "Transcript" link leads, by the transcript's address. The site's build leaves it out and
  // gets the public address. A preview gives its own, or null for no link, because the public page may not exist yet.
  talkHref?: (slug: string) => string | null;
  // The hub layout only. Where the request form sends a request, where the speaker kit is downloaded, and the
  // page of a topic. Each is left out until the site has it, and the page then has no form, no kit and plain tags.
  requestAction?: string | null;
  speakerKitHref?: string | null;
  topicHref?: (topic: string) => string | null;
};

// What the AI Realized website shows in its header and footer, read from the live site on November 16, 2026.
// The name leads to the current site until the new one is at airealized.org.
// The list page's heading and line are her words of December 9, 2026: the menu of the current site links to the
// list as "Speakers". The address stays /people/.
export const AI_REALIZED: Required<Pick<SiteConfig, 'siteName' | 'homeUrl' | 'footer' | 'list'>> = {
  siteName: 'AI Realized',
  homeUrl: 'https://www.airealizedsummit.com/',
  list: {
    heading: 'AI Realized Speakers',
    link: 'Speakers',
    line: 'Executives who have shared what they learned leading enterprise AI at AI Realized events and on the podcast.',
  },
  footer: {
    heading: 'Join AI Realized',
    text: 'Connect with enterprise leaders putting AI into practice.',
    links: [
      { label: 'Join our Mailing List', url: 'https://www.airealizedsummit.com/subscribe' },
      { label: 'Subscribe to the Newsletter', url: 'https://airealizednow.substack.com/' },
    ],
  },
};

export const personUrl = (config: SiteConfig, slug: string): string => `${config.siteBaseUrl}${config.peoplePath}/${slug}/`;
export const listUrl = (config: SiteConfig): string => `${config.siteBaseUrl}${config.peoplePath}/`;

// The order the API gives is kept (newest first). Within one day, what does not play comes first, so an event's
// own row sits right above the recordings of it.
function inOrder(items: Item[]): Item[] {
  return items
    .map((item, i) => ({ item, i, plain: plays(item) ? 1 : 0 }))
    .sort((a, b) => (dateOf(a.item) === dateOf(b.item) && dateOf(a.item) ? a.plain - b.plain || a.i - b.i : a.i - b.i))
    .map((x) => x.item);
}

// Each item shows its source, its date and the professional's role in it (R67), and links to where it is hosted (R21).
function itemHtml(item: Item): string {
  const links = item.links.map((l) => ({ ...l, url: safeUrl(l.url) })).filter((l): l is { url: string; source: string | null } => l.url !== null);
  const first = links[0];
  const title = first ? `<a href="${esc(first.url)}">${esc(item.title)}</a>` : esc(item.title);
  const facts = [
    `<span class="role">${esc(roleText(item))}</span>`,
    `<span class="kind">${esc(KIND[item.kind] ?? item.kind)}</span>`,
    dateOf(item) ? `<time datetime="${esc(dateOf(item) as string)}">${esc(longDate(dateOf(item) as string))}</time>` : '',
    first ? `<span class="source">${esc(sourceName(first))}</span>` : '',
  ].filter((f) => f !== '');
  // Other places the same item is published. An audio file is played here, not listed as a place.
  const others = links.slice(1).filter((l) => !/\.(mp3|m4a)$/i.test(new URL(l.url).pathname)).map((l) => `<a href="${esc(l.url)}">Also on ${esc(sourceName(l))}</a>`);
  // Each item is a card: what plays, on top, then what it is. The first link that can play in place is the one
  // played, so an episode whose first link is its page still plays its audio here.
  const media = links.map((l) => player(l.url, item.title, undefined, item.start)).find((m) => m !== '') ?? '';
  // An item with nothing to play (an event, an article) is a short row across the list, not a card with an
  // empty picture's worth of space.
  return `<li class="item${media ? '' : ' plain'}">${media}<div class="item-text"><h3>${title}</h3><p class="facts">${facts.join(' <span aria-hidden="true">·</span> ')}</p>${others.length ? `<p class="also">${others.join(', ')}</p>` : ''}</div></li>`;
}

// The photo, or the initials in its place when the professional asked for the photo to be removed (R65).
function avatar(fields: Record<string, unknown>, name: string, photoSrc: string | null): string {
  if (photoSrc) {
    // One size and one shape for every photo. The framing classes put the face in the middle of the circle.
    const framing = frameClasses((fields.photo as { frame?: unknown } | undefined)?.frame);
    return `<span class="avatar"><img${framing ? ` class="${framing}"` : ''} src="${esc(photoSrc)}" alt="${esc(`Photo of ${name}`)}" width="200" height="200"></span>`;
  }
  const fromName = name.split(/\s+/).filter(Boolean);
  const initials = text(fields.initials) ?? `${fromName[0]?.[0] ?? ''}${fromName.length > 1 ? (fromName[fromName.length - 1]?.[0] ?? '') : ''}`.toUpperCase();
  return `<div class="avatar initials" role="img" aria-label="${esc(`Initials of ${name}`)}">${esc(initials)}</div>`;
}

// Every page has the site's header (its name, and the link to the people list), then the page, then the site's
// footer: the invitation to join when the site has one, and the privacy policy link (website minimum, item 6).
function shell(config: SiteConfig, title: string, description: string, canonical: string, body: string, extraHead = ''): string {
  const css = config.stylesheetHref ?? `${config.peoplePath}/people.css`;
  const home = safeUrl(config.homeUrl) ?? `${config.siteBaseUrl}/`;
  const joinLinks = (config.footer?.links ?? [])
    .map((l) => ({ label: l.label, url: safeUrl(l.url) }))
    .filter((l): l is { label: string; url: string } => l.url !== null)
    .map((l) => `<a class="button" href="${esc(l.url)}">${esc(l.label)}</a>`);
  const join = config.footer
    ? `<div class="join"><div><h2>${esc(config.footer.heading)}</h2><p>${esc(config.footer.text)}</p></div>${joinLinks.length ? `<p class="join-links">${joinLinks.join('')}</p>` : ''}</div>\n`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="stylesheet" href="${esc(css)}">
${extraHead}</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
<header class="site-header"><a class="site-name" href="${esc(home)}">${esc(config.siteName)}</a><nav aria-label="Site"><a href="${esc(listUrl(config))}">${esc(config.list?.link ?? 'People')}</a></nav></header>
<main id="main" class="people">
${body}
</main>
<footer class="site-footer">
${join}<p class="legal"><a href="${esc(config.privacyPolicyUrl)}">Privacy policy</a></p>
</footer>
</body>
</html>
`;
}

// A person page. The order follows R65: the photo, then the name, the current title and company, the topics the
// person is known for, and a short bio. Then the work, newest first, each item with its source, date and role
// (R66, R67). Items are grouped by topic once topics exist. Until then they are listed by date.
export function renderPersonPage(person: Person, structuredData: unknown, config: SiteConfig, photoSrc: string | null, page: PageOptions = {}): string {
  // A recording whose transcript is published links to its page on this site.
  const talkHref = (slug: string): string | null => (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) ? null : page.talkHref ? page.talkHref(slug) : talkUrl(config, slug));
  const f = person.fields;
  const name = text(f.name);
  if (!name) throw new Error('a person page needs a published name');
  const title = text(f.title);
  const company = text(f.company);
  const bio = text(f.bio);
  const linkedin = safeUrl(f.linkedin_url);
  const topics = Array.isArray(f.topics) ? f.topics.map(text).filter((t): t is string => t !== null) : [];
  const role = [title, company].filter((x): x is string => x !== null).join(', ');
  const items = [...(person.items ?? [])].sort((a, b) => (dateOf(b) ?? '').localeCompare(dateOf(a) ?? '') || a.title.localeCompare(b.title));

  const layout = page.layout ?? DEFAULT_LAYOUT;
  const timeline = layout === 'timeline';
  const hub = layout === 'hub';
  const speaker = layout === 'speaker';
  const work = timeline
    ? timelineHtml(items, { pictureSrc: page.pictureSrc ?? (() => null), talkHref })
    : `<ul class="items">${inOrder(items).map(itemHtml).join('\n')}</ul>`;

  // A bio keeps its paragraphs: a blank line starts a new one.
  const paragraphs = bio ? bio.split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x !== '') : [];

  const body = speaker
    ? speakerBody(
        { siteName: config.siteName, name, role, avatar: avatar(f, name, photoSrc), paragraphs, linkedin, fields: f, items, hidden: person.hidden_sections ?? [], speaks: person.speaks, view: person.page_view ?? null, drafts: person.drafts ?? null, logos: person.logos ?? null, signatureItems: person.signature_items ?? null },
        { pictureSrc: page.pictureSrc ?? (() => null), talkHref, speakerKitHref: page.speakerKitHref, logoSrc: page.logoSrc, otherAction: page.otherAction, sectionBands: page.sectionBands === true, inviteNote: page.inviteNote === true, invite: page.invite ? { action: page.invite.action, privacyPolicyUrl: config.privacyPolicyUrl, greeting: page.invite.greeting ?? null } : null },
      )
    : hub
    ? hubBody(
        { siteName: config.siteName, name, role, avatar: avatar(f, name, photoSrc), paragraphs, linkedin, fields: f, items, hidden: person.hidden_sections ?? [], featured: person.featured ?? null },
        { pictureSrc: page.pictureSrc ?? (() => null), talkHref, requestAction: page.requestAction, speakerKitHref: page.speakerKitHref, topicHref: page.topicHref },
      )
    : `<article class="person">
<header class="person-header">
${avatar(f, name, photoSrc)}
<div class="person-intro">
<h1>${esc(name)}</h1>
${role ? `<p class="role-line">${esc(role)}</p>` : ''}
${topics.length ? `<ul class="topics" aria-label="Known for">${topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
</div>
</header>
${paragraphs.length || linkedin || items.length ? `<div class="person-body">
${paragraphs.length ? `<section aria-labelledby="about"><h2 id="about">About</h2>${paragraphs.map((x) => `<p class="bio">${esc(x)}</p>`).join('')}</section>` : ''}
${linkedin ? `<p class="links"><a class="button" href="${esc(linkedin)}" rel="me">${esc(name)} on LinkedIn</a></p>` : ''}
${items.length ? `<section aria-labelledby="work"><h2 id="work">Work</h2>${work}</section>` : ''}
</div>` : ''}
</article>`;

  // The structured data the API supplied goes in unchanged. "<" is written as its JSON escape so that no text inside
  // it can end the script element. The data a reader parses is identical.
  const ld = structuredData ? `<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>\n` : '';
  // The timeline's ribbon and arrows are the kit's own script, a file beside the stylesheet. Without it a card
  // opens its list view, and the page still works.
  const script = timeline || hub || speaker ? `<script type="module" src="${esc(page.scriptHref ?? `${config.peoplePath}/people.js`)}"></script>\n` : '';
  const description = [name, role].filter((x) => x !== '').join(': ');
  return shell(config, `${name} | ${config.siteName}`, description, personUrl(config, person.slug), body, ld + script);
}

// The page that lists the live person pages and links to each one (website minimum, item 7).
// ------------------------------------------------------------------------------------------------ a talk's transcript page
//
// One page for one recording (spec item 1.6, migrations 0029, 0044 and 0045): its title, its event and date and
// the people on it who have a page here, in the teal band a person page opens with; then, between the margins a
// person page has, the video, which plays in place as a card's does, their pull quotes, and the transcript when one
// is published, each quote and each paragraph linked to its moment in the video (R26). On a wide screen the video
// is on the left and stays in view while the words scroll on the right. A talk without captions has its page
// without a transcript. The text is in the page as it is delivered, with structured data, so a search engine or
// an AI assistant reads it without running anything. There is no summary and no chapters for now.
export type Talk = {
  slug: string;
  title: string;
  kind?: string | null;
  published_on?: string | null;
  // What the recording comes from: an event, or a podcast episode. From migration 0047 on the page is also given
  // whether it is an event, and the event's city, audience range and line about who attended, for the "About the
  // event" box under the video.
  event?: {
    title?: string | null; url?: string | null; kind?: string | null; city?: string | null;
    audience?: { low?: number | null; high?: number | null } | null; attended?: string | null;
  } | null;
  // The site's one sentence about its organization, the same on every talk page of the site. It is in what a page
  // is given from migration 0047 on, null while the site has none. Without the key there is no box.
  about?: string | null;
  video?: { id?: string | null; url?: string | null } | null;
  // Whether the Platform holds its own copy of the picture of the video (migration 0046), and where the page
  // loads that copy from, which whoever builds the page fills in. Without it the player has no picture in front.
  picture?: boolean | null;
  picture_src?: string | null;
  // Every speaker of the recording, in the order of the "Speakers" list (migration 0048; her notes of December 2,
  // 2026). The title and the company are those the organization published for the event, for every speaker: the
  // page is the record of that event, and the link to a person's page carries their current title. A speaker
  // whose own page is live on the site has its address in "slug". A speaker without one has none. The photo and
  // where the page loads it from are filled in by whoever builds the page, for a speaker with an address only.
  people?: Array<{ name?: string | null; slug?: string | null; role?: string | null; title?: string | null; company?: string | null; photo?: { frame?: unknown } | null; photo_src?: string | null }> | null;
  // The questions the recording answers, three to five, each with its answer: the approved ones (migration 0048).
  faqs?: Array<{ question?: string | null; answer?: string | null }> | null;
  words?: number | null;
  // Null or left out for a page without a transcript.
  paragraphs?: Array<{ t: number; text: string }> | null;
  transcript?: boolean | null;
  // Each quote is a person's own words from the published transcript, with the second they are said at.
  quotes?: Array<{ name?: string | null; slug?: string | null; quote?: string | null; at?: number | null }> | null;
};
const TALK_KIND: Record<string, string> = { talk: 'Talk', panel: 'Panel', video: 'Video', clip: 'Clip' };
export const TALKS_PATH = '/talks';
export const talkUrl = (config: SiteConfig, slug: string): string => `${config.siteBaseUrl}${TALKS_PATH}/${slug}/`;

const clock = (t: number): string => {
  const s = Math.max(0, Math.floor(t));
  const two = (n: number): string => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};

// Whether a pull quote starts or stops in the middle of a sentence (her note of December 1, 2026, 12:05 pm). The
// page then writes an ellipsis at that end of the quote. The stored quote is never changed: it stays word for word
// as the transcript has it. A quote is found in the paragraph it was taken from, the one that starts at the quote's
// second, the way the database finds it (core.quote_moment): without the speaker's name in front, with either kind
// of quotation mark and apostrophe, and with any run of spaces as one. A quote that is not found gets no ellipsis.
const SPEAKER_LABEL = /^(\p{Lu}[\p{L}.'-]*(?: \p{Lu}[\p{L}.'-]*){0,3}):(?:\s|$)/u;
const SENTENCE_END = /[.!?]["')\]]*$/;
const plainQuote = (s: string): string => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();
export function quoteEdges(quote: string, at: number, paragraphs: Array<{ t: number; text: string }>): { before: boolean; after: boolean } {
  const q = plainQuote(quote);
  const lines = paragraphs.map((p) => ({ t: Number.isFinite(p.t) ? Math.max(0, Math.floor(p.t)) : 0, line: String(p.text ?? '').trim().replace(/\s+/g, ' ') }));
  const labeled = (line: string): boolean => line.startsWith('>>') || SPEAKER_LABEL.test(line);
  for (let n = 0; q !== '' && n < lines.length; n += 1) {
    const here = lines[n] as { t: number; line: string };
    if (here.t !== at) continue;
    const body = plainQuote(here.line.startsWith('>>') ? here.line.slice(2) : here.line.replace(SPEAKER_LABEL, ''));
    const i = body.indexOf(q);
    if (i < 0) continue;
    const lead = body.slice(0, i).replace(/[\s"'(\[]+$/, '');
    const rest = body.slice(i + q.length).replace(/^["')\]]+/, '');
    const previous = n > 0 ? plainQuote((lines[n - 1] as { line: string }).line) : '';
    const next = n + 1 < lines.length ? (lines[n + 1] as { line: string }).line : '';
    // At the start of a paragraph a quote starts a sentence, unless the paragraph carries on the one before it,
    // which a paragraph cut at 75 seconds does. At its end the same holds for the paragraph after it.
    const before = lead !== '' ? !SENTENCE_END.test(lead) : !labeled(here.line) && previous !== '' && !SENTENCE_END.test(previous);
    const closed = SENTENCE_END.test(q);
    const after = closed ? false : rest.trim() !== '' ? !/^[.!?]/.test(rest) : next !== '' && !labeled(next);
    return { before, after };
  }
  return { before: false, after: false };
}
const ELLIPSIS = '...';

export function renderTalkPage(talk: Talk, config: SiteConfig): string {
  const url = talkUrl(config, talk.slug);
  const video = talk.video?.id && /^[A-Za-z0-9_-]{6,20}$/.test(talk.video.id) ? talk.video.id : null;
  const watch = video ? `https://www.youtube.com/watch?v=${video}` : safeUrl(talk.video?.url);
  // The "Speakers" list (her notes of December 2, 2026, 11:53 am and 12:15 pm): every speaker of the recording.
  // One with a page on the site has an address and is linked. One without has none: an address that is not a
  // page's address is dropped, and the speaker stays, unlinked. The moderator is first, then the others as the
  // page is given them.
  type Speaker = { name: string; slug: string | null; role?: string | null; title?: string | null; company?: string | null; photo?: { frame?: unknown } | null; photo_src?: string | null };
  const listed: Speaker[] = (talk.people ?? [])
    .filter((p): p is { name: string } & typeof p => typeof p.name === 'string' && p.name.trim() !== '')
    .map((p) => ({ ...p, name: p.name.trim(), slug: typeof p.slug === 'string' && /^[a-z0-9-]+$/.test(p.slug) ? p.slug : null }));
  const people = [...listed.filter((p) => p.role === 'moderator'), ...listed.filter((p) => p.role !== 'moderator')];
  const isPanel = talk.kind === 'panel';
  // A person's first name, for "In Avery's words". Two speakers of one recording with the same first name are
  // each named in full.
  const first = (name: string): string => name.split(/\s+/)[0] ?? name;
  const shortName = (p: Speaker): string => (people.filter((o) => first(o.name) === first(p.name)).length > 1 ? p.name : first(p.name));
  const eventUrl = safeUrl(talk.event?.url);
  const eventName = text(talk.event?.title);
  const facts = [
    eventName ? (eventUrl ? `<a href="${esc(eventUrl)}">${esc(eventName)}</a>` : esc(eventName)) : '',
    talk.published_on ? `<time datetime="${esc(talk.published_on)}">${esc(longDate(talk.published_on))}</time>` : '',
  ].filter((x) => x !== '');
  const said = (talk.paragraphs ?? []).filter((p) => typeof p.text === 'string' && p.text.trim() !== '');
  const moment = (at: number): string => (video ? `<a class="talk-time" href="${watch}&amp;t=${at}s">${clock(at)}</a>` : `<span class="talk-time">${clock(at)}</span>`);
  // Pull quotes show only with the transcript they are taken from. Each is in curly quotation marks, with the
  // ellipsis of a quote that starts or stops mid-sentence inside them (her note of December 2, 2026). A quote that
  // is stored with quotation marks of its own around it keeps those and gets no second pair.
  const inMarks = (quote: string, edges: { before: boolean; after: boolean }): string => {
    const inner = `${edges.before ? ELLIPSIS : ''}${esc(quote)}${edges.after ? ELLIPSIS : ''}`;
    return /^["\u201C]/.test(quote) && /["\u201D]$/.test(quote) ? inner : `\u201C${inner}\u201D`;
  };
  // The quotes are grouped by person, in the order of the "Speakers" list, each group headed with the person's
  // first name: "In Avery's words". A panel shows two quotes of a person, and a talk three. Which two is the
  // database's to say: the first two by time among those she has not hidden. The name is in the heading, so a
  // quote has its time under it and nothing else.
  // Every listed speaker's quotes are shown, whether or not they have a page on the site (her decision of
  // December 3, 2026, 6:00 pm; migration 0051). A quote of a speaker with a page carries that page's address and
  // is matched by it. A quote of a speaker without one carries no address and is matched by the name the list has
  // for them. A quote with an address that is not a page's address is dropped, as before.
  const mostQuotes = isPanel ? 2 : 3;
  const allQuotes = said.length === 0 ? [] : (talk.quotes ?? [])
    .filter((x): x is { name: string; slug: string | null | undefined; quote: string; at: number } =>
      typeof x.quote === 'string' && x.quote.trim() !== '' && typeof x.name === 'string' && x.name.trim() !== '' && Number.isFinite(x.at) && (x.slug === null || x.slug === undefined || (typeof x.slug === 'string' && /^[a-z0-9-]+$/.test(x.slug))))
    .map((x) => ({ name: x.name.trim(), slug: x.slug ?? null, quote: x.quote, at: Math.max(0, Math.floor(x.at)) }))
    .sort((a, b) => a.at - b.at);
  const quotes = people
    // The heading's identifier is the page's address, or the speaker's place in the list where there is none.
    .map((p, i) => ({ p, key: p.slug ?? `speaker_${i + 1}`, own: allQuotes.filter((x) => (p.slug !== null ? x.slug === p.slug : x.slug === null && x.name === p.name && people.findIndex((o) => o.slug === null && o.name === p.name) === i)).slice(0, mostQuotes) }))
    .filter((g) => g.own.length > 0)
    .map((g) => `<section class="talk-quotes-of" aria-labelledby="talk-quotes-${esc(g.key)}"><h2 id="talk-quotes-${esc(g.key)}">In ${esc(shortName(g.p))}'s words</h2>
${g.own.map((x) => `<blockquote><p>${inMarks(x.quote.trim(), quoteEdges(x.quote, x.at, said))}</p><footer>${moment(x.at)}</footer></blockquote>`).join('\n')}
</section>`);
  // A speaker's name starts a paragraph only where the speaker changes, in bold. The stored transcript keeps every
  // name it has. A paragraph that starts with ">>" is a change to a speaker the captions do not name.
  let speaking: string | null = null;
  const shownText: string[] = [];
  const paragraphs = said
    .map((p) => {
      const at = Number.isFinite(p.t) ? Math.max(0, Math.floor(p.t)) : 0;
      const line = p.text.trim();
      const label = SPEAKER_LABEL.exec(line);
      if (line.startsWith('>>')) speaking = null;
      if (!label) { shownText.push(line); return `<p>${moment(at)} ${esc(line)}</p>`; }
      const name = (label[1] as string).replace(/\s+/g, ' ');
      const rest = line.slice(label[0].length).trim();
      if (speaking !== null && name.toLowerCase() === speaking.toLowerCase()) { shownText.push(rest); return `<p>${moment(at)} ${esc(rest)}</p>`; }
      speaking = name;
      shownText.push(`${name}: ${rest}`);
      return `<p>${moment(at)} <strong class="talk-speaker">${esc(name)}:</strong> ${esc(rest)}</p>`;
    });
  // The video plays in place, as on a card: the picture is the Platform's own copy, and YouTube's player loads
  // only when the visitor opens it. A video that is not on YouTube keeps a link alone.
  const picture = typeof talk.picture_src === 'string' && talk.picture_src !== '' ? talk.picture_src : null;
  const frame = video && watch ? player(watch, talk.title, picture) : '';
  const watching = watch
    ? `<div class="talk-watch">
${frame}
<p class="talk-link"><a href="${esc(watch)}">Watch on YouTube</a></p>
</div>`
    : '';
  // "About the event", under the video (her notes of December 1, 2026). Line 1: the event's city and a link to
  // its page; the header already names the event and its date. Line 2: the audience range and the line about who
  // attended. Line 3: the site's sentence, after a fixed label in bold so it does not read as part of this event.
  // A recording that comes from no event has the sentence alone under the site's name, without the label: the
  // page writes the site's name and "is" in front of the stored text instead (her correction of 2:38 pm).
  const isEvent = talk.event?.kind === 'event';
  const city = isEvent ? text(talk.event?.city) : null;
  const low = Number(talk.event?.audience?.low);
  const high = Number(talk.event?.audience?.high);
  const range = isEvent && Number.isInteger(low) && Number.isInteger(high) && low > 0 && high >= low ? `${low} to ${high} people` : null;
  // The line about who attended ends in a period on the page, typed with one or not. The stored line stays as
  // typed (her answer of December 2, 2026).
  const typed = isEvent ? text(talk.event?.attended) : null;
  const attended = typed === null || /[.!?]["')\u201D\u2019]?$/.test(typed) ? typed : `${typed}.`;
  const sentence = text(talk.about);
  const place = [city ? esc(city) : '', isEvent && eventUrl ? `<a href="${esc(eventUrl)}">Event page</a>` : ''].filter((x) => x !== '');
  const aboutLines = talk.about === undefined ? [] : [
    place.length ? `<p class="talk-event-place">${place.join(' <span aria-hidden="true">·</span> ')}</p>` : '',
    range || attended ? `<p><strong>Audience:</strong> ${esc([range, attended].filter((x) => x !== null).join('. '))}</p>` : '',
    !sentence ? '' : isEvent ? `<p><strong>Organized by ${esc(config.siteName)},</strong> ${esc(sentence)}</p>` : `<p>${esc(config.siteName)} is ${esc(sentence)}</p>`,
  ].filter((x) => x !== '');
  const about = aboutLines.length
    ? `<section class="talk-event" aria-labelledby="talk-event">
<h2 id="talk-event">${isEvent ? 'About the event' : `About ${esc(config.siteName)}`}</h2>
${aboutLines.join('\n')}
</section>`
    : '';
  // The order on every screen (her note of December 2, 2026): the video, "Watch on YouTube", the box, the pull
  // quotes, then the transcript. On a wide screen the first four are the left column and the transcript alone is
  // the right one. Nothing is pinned while the page scrolls.
  const inTheirWords = quotes.length ? `<div class="talk-quotes">\n${quotes.join('\n')}\n</div>` : '';
  // "Questions this talk answers", or "this panel": three to five, each with its answer, under the quotes. They
  // show only with the transcript their answers come from, and the page shows no time beside an answer.
  // They are an accordion, as on her podcast episode pages (her note of December 2, 2026, 6:01 pm): each question
  // shows, and its answer opens on a click. An answer is in the page's HTML whether it is open or not, in a
  // "details" that is closed, so a search engine reads the same words the FAQPage data has.
  const asked = said.length === 0 ? [] : (talk.faqs ?? [])
    .map((f) => ({ q: text(f.question), a: text(f.answer) }))
    .filter((f): f is { q: string; a: string } => f.q !== null && f.a !== null)
    .slice(0, 5);
  const questions = asked.length >= 3
    ? `<section class="talk-faq" aria-labelledby="talk-faq"><h2 id="talk-faq">Questions this ${isPanel ? 'panel' : 'talk'} answers</h2>
${asked.map((f) => `<details class="talk-faq-item"><summary><h3>${esc(f.q)}</h3></summary><p>${esc(f.a)}</p></details>`).join('\n')}
</section>`
    : '';
  // The transcript is closed until the visitor opens it with "Show the transcript" (her note of December 2, 2026,
  // 6:01 pm). Every paragraph is in the page's HTML either way: a closed "details" keeps its text out of sight and
  // takes nothing out of the page, and no script opens it. The row reads "Hide the transcript" while it is open.
  const words = paragraphs.length
    ? `<section class="talk-text" aria-labelledby="talk-transcript"><h2 id="talk-transcript">Transcript</h2>
<details class="talk-fold">
<summary><span class="talk-fold-closed">Show the transcript</span><span class="talk-fold-open">Hide the transcript</span></summary>
${paragraphs.join('\n')}
<p class="talk-note">This transcript was made from the video's captions. Each time opens the video at that moment.</p>
</details>
</section>`
    : '';
  // The body (her note of December 2, 2026, 6:15 pm). On a laptop the top row has the video with its link on the
  // left and, on the right, "About the event" and then the quotes. Under it, across the page, come the transcript
  // and then the questions. The order in the page is the order on a phone: the video, the box, the quotes, the
  // transcript, the questions. A page without a transcript has no quotes and stays one column, the video, its link
  // and the box (a reading in decision 47 that she approved).
  const aside = [about, inTheirWords].filter((x) => x !== '').join('\n');
  const top = watching || aside
    ? `<div class="talk-top${watching && aside && words ? ' talk-two' : ''}">\n${[watching, aside ? `<div class="talk-aside">\n${aside}\n</div>` : ''].filter((x) => x !== '').join('\n')}\n</div>`
    : '';
  const body = `<article class="talk">
<header class="page-header talk-header${people.length ? ' talk-header-two' : ''}">
<div class="talk-head">
<p class="talk-kind">${esc(TALK_KIND[talk.kind ?? ''] ?? 'Recording')}</p>
<h1>${esc(talk.title)}</h1>
${facts.length ? `<p class="talk-facts">${facts.join(' <span aria-hidden="true">·</span> ')}</p>` : ''}
</div>
${people.length ? `<section class="talk-speakers" aria-labelledby="talk-speakers"><h2 id="talk-speakers">${people.length === 1 ? 'Speaker' : 'Speakers'}</h2>
<ul>
${people.map((p) => {
    // A photo only for a speaker with a page, where that page shows one. Anyone else has initials.
    const src = p.slug && typeof p.photo_src === 'string' && p.photo_src !== '' ? p.photo_src : null;
    const framing = frameClasses(p.photo?.frame);
    const words = p.name.split(/\s+/).filter(Boolean);
    const initials = `${words[0]?.[0] ?? ''}${words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''}`.toUpperCase();
    const face = src ? `<span class="avatar"><img${framing ? ` class="${framing}"` : ''} src="${esc(src)}" alt="" width="200" height="200"></span>` : `<span class="avatar initials" aria-hidden="true">${esc(initials)}</span>`;
    const role = [text(p.title), text(p.company)].filter((x): x is string => x !== null).join(', ');
    const named = p.slug ? `<a href="${esc(personUrl(config, p.slug))}">${esc(p.name)}</a>` : esc(p.name);
    return `<li>${face}<div><p class="talk-speaker-name">${named}${p.role === 'moderator' ? ' <span class="talk-moderator">Moderator</span>' : ''}</p>${role ? `<p class="talk-speaker-role">${esc(role)}</p>` : ''}</div></li>`;
  }).join('\n')}
</ul>
</section>` : ''}
</header>
<div class="person-body talk-body">
${[top, words, questions].filter((x) => x !== '').join('\n')}
</div>
</article>`;
  // Structured data, and only what the page shows (her note of December 2, 2026, item 5). The video with its
  // transcript as the page prints it. The event with its name and its page, and for an event its date, its city
  // where the box shows one, and the site's organization as its organizer. Each speaker as a person, with the
  // title and company beside their name and, for one with a page, that page's address. The questions with their
  // answers, as a second block, once the page shows them.
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'VideoObject', name: talk.title, url };
  if (said.length) data.transcript = shownText.join(' ');
  if (video) data.embedUrl = `https://www.youtube.com/embed/${video}`;
  if (talk.published_on) data.datePublished = talk.published_on;
  if (eventName) {
    data.recordedAt = {
      '@type': 'Event', name: eventName, ...(eventUrl ? { url: eventUrl } : {}),
      ...(isEvent && talk.published_on ? { startDate: talk.published_on } : {}),
      ...(isEvent && city && talk.about !== undefined ? { location: { '@type': 'Place', name: city, address: { '@type': 'PostalAddress', addressLocality: city } } } : {}),
      ...(isEvent ? { organizer: { '@type': 'Organization', name: config.siteName, url: `${config.siteBaseUrl}/` } } : {}),
    };
  }
  if (people.length) {
    data.contributor = people.map((p) => ({
      '@type': 'Person', name: p.name, ...(p.slug ? { url: personUrl(config, p.slug) } : {}),
      ...(text(p.title) ? { jobTitle: text(p.title) } : {}),
      ...(text(p.company) ? { worksFor: { '@type': 'Organization', name: text(p.company) } } : {}),
    }));
  }
  const block = (x: unknown): string => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>\n`;
  const faqData = questions
    ? { '@context': 'https://schema.org', '@type': 'FAQPage', url, mainEntity: asked.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }
    : null;
  const ld = `${block(data)}${faqData ? block(faqData) : ''}`;
  const description = `${said.length ? 'Transcript of ' : ''}${talk.title}${eventName ? `, ${eventName}` : ''}.`;
  return shell(config, said.length ? `${talk.title}: transcript` : talk.title, description, url, body, ld);
}

export function renderPeopleList(people: Array<{ person: Person; photoSrc: string | null }>, config: SiteConfig): string {
  const cards = people
    .map(({ person, photoSrc }) => ({ person, photoSrc, name: text(person.fields.name) }))
    .filter((p): p is { person: Person; photoSrc: string | null; name: string } => p.name !== null)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ person, photoSrc, name }) => {
      const role = [text(person.fields.title), text(person.fields.company)].filter((x): x is string => x !== null).join(', ');
      return `<li class="card">${avatar(person.fields, name, photoSrc)}<h2><a href="${esc(config.peoplePath)}/${esc(person.slug)}/">${esc(name)}</a></h2>${role ? `<p class="role-line">${esc(role)}</p>` : ''}</li>`;
    });
  // The heading, the line under it and the browser's title are the site's own (config.list). A heading that
  // already holds the site's name is the whole title.
  const heading = config.list?.heading ?? 'People';
  const line = config.list?.line ?? null;
  const body = `<header class="page-header"><h1>${esc(heading)}</h1>${line ? `\n<p class="page-line">${esc(line)}</p>` : ''}</header>
<div class="people-list">
${cards.length ? `<ul class="cards">${cards.join('\n')}</ul>` : '<p>No pages are published yet.</p>'}
</div>`;
  const title = heading.includes(config.siteName) ? heading : `${heading} | ${config.siteName}`;
  return shell(config, title, line ?? `People who have spoken and written with ${config.siteName}`, listUrl(config), body);
}

export function renderSitemap(config: SiteConfig, slugs: string[], talks: string[] = []): string {
  const urls = [listUrl(config), ...slugs.map((s) => personUrl(config, s)), ...talks.map((s) => talkUrl(config, s))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}
</urlset>
`;
}
