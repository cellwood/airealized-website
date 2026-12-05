// The hub layout of a person page (Christina's design of November 19, 2026, "version 2").
//
// The page is a hub for everyone who might want to work with the person: an event organizer, a podcast host, a
// journalist, someone looking for an advisor or a board director, a recruiter. It has a fixed order of sections,
// the same for everyone, and one card style:
//
//    1 the header    photo, name, title and company, location, the speaker kit, what they are open to
//    2 About         the short bio
//    3 At a glance   current role, two prior roles, industries, boards, location, languages
//    4 Expertise     one line for each, and up to four topic tags
//    5 Featured      the one pinned item by itself, with one or two pull quotes
//    6 Speaking      one card for each event they spoke at, newest first, theirs and other organizations'
//    7 Podcasts      one square card for each episode, with the site's audio player and one pull quote
//    8 Writing       one picture card for each article they wrote
//    9 Featured in AI Realized Now   the site's own articles and readouts that feature them
//   10 In the news   press from other organizations
//   11 Signature talks
//   12 Experience    roles, board roles, advisory roles
//   13 Education and recognition
//   14 What people say
//   15 Practical details
//   16 Requests      one form
//
// The speaker kit and what the person is open to are in the header and again under the last section.
//
// A section with nothing to show is not written at all: no heading and no gap. The smallest page is the header,
// About and one item, and it is still a whole page.
//
// The cards are the timeline's cards (timeline.ts): the strip that names the source, the 16 to 9 picture, the
// date, the "Type: title" lines, the tags, the story ribbon and the list view. What differs is where they sit:
// under a heading for the kind of work, newest first, in one row. A card is one size in every section, however
// many there are (her fix of November 19, 2026). The row uses the width of the page, and when it holds more
// cards than fit it scrolls, with arrows.
//
// A section's data is a published field of the person. A field the API does not send is a section that is not
// there, so this file can know about fields that later migrations add.
import { dateOf, esc, isAudio, mediaOf, roleText, safeUrl, sourceName, text, typeSign } from './parts.ts';
import type { Item } from './parts.ts';
import { ICON, cardHtml, cardsOf, everyItem, isTall, shortDate } from './timeline.ts';
import type { Card, TimelineOptions } from './timeline.ts';

export type HubOptions = TimelineOptions & {
  // Where the request form sends a request. Without it the page has no form, and "Open to" is a line of labels.
  requestAction?: string | null;
  // Where the speaker kit is downloaded from, when the person has one.
  speakerKitHref?: string | null;
  // The page of a topic on this site, when the site has topic pages.
  topicHref?: (topic: string) => string | null;
};

export type HubParts = {
  siteName: string; // whose site the page is on: "AI Realized"
  name: string;
  role: string; // "title, company"
  avatar: string; // the photo or the initials, already written
  paragraphs: string[]; // the bio
  linkedin: string | null;
  fields: Record<string, unknown>;
  items: Item[];
  // The sections left off this person's page, by their ids, and the item pinned as Featured (migration 0021).
  hidden?: string[];
  featured?: { item_id?: unknown; quotes?: unknown } | null;
};

// What a person can be open to, in the order the page lists them. The key is the requester type a request of
// that kind comes from (R33, R34).
export const OPEN_TO: Array<[string, string]> = [
  ['event_organizer', 'Speaking'],
  ['podcast_host', 'Podcasts'],
  ['press', 'Media comment'],
  ['advisory_board', 'Advising'],
  ['board_of_directors', 'Board roles'],
  ['recruiter', 'Recruiter contact'],
];

// What the button for one of those says when the page has a request form, where it differs from the label.
const OPEN_BUTTON: Record<string, string> = { board_of_directors: 'Discuss a board seat' };

// How many people an event of each kind draws (her numbers of November 19, 2026).
export const AUDIENCE: Record<string, string> = { summit: '200 to 350', salon: '75 to 150', roundtable: '20 to 50' };

// How a person takes part, as the database stores it (migration 0020) and as the page says it.
const FORMATS: Record<string, string> = { in_person: 'In person', virtual: 'Virtual' };

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter((t): t is string => t !== null) : []);
const records = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)) : [];
const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

// The person's topics: the ones they chose, when the page has them. Until then, the topics of their appearances
// and items, the most used first.
function topicsOf(fields: Record<string, unknown>, items: Item[]): string[] {
  const chosen = strings(fields.topics);
  if (chosen.length > 0) return chosen;
  const count = new Map<string, { topic: string; n: number }>();
  const seenAppearance = new Set<string>();
  const add = (raw: unknown): void => {
    const topic = text(raw);
    if (!topic) return;
    const key = topic.toLowerCase();
    const at = count.get(key);
    if (at) at.n += 1;
    else count.set(key, { topic, n: 1 });
  };
  for (const item of items) {
    for (const t of item.topics ?? []) add(t);
    const a = item.appearance;
    if (a && !seenAppearance.has(a.work_id)) {
      seenAppearance.add(a.work_id);
      for (const t of a.topics ?? []) add(t);
    }
  }
  return [...count.values()].sort((a, b) => b.n - a.n || a.topic.localeCompare(b.topic)).slice(0, 12).map((x) => x.topic);
}

const isArticle = (item: Item): boolean => item.kind === 'article';
const authored = (card: Card): boolean => (card.own ?? card.items[0])?.role !== 'subject';

// A row of cards, each the one size. The arrows are in the page for every row and stay hidden until the script
// finds that the row holds more than fits (rows in people.js).
export function rowHtml(cards: string[], label: string): string {
  return `<div class="hb-scroll"><button type="button" class="tl-arrow hb-prev" aria-label="${esc(`Newer ${label}`)}" hidden>${ICON.earlier}</button><ul class="hb-cards">
${cards.join('\n')}
</ul><button type="button" class="tl-arrow hb-next" aria-label="${esc(`Older ${label}`)}" hidden>${ICON.later}</button></div>`;
}

type Link = { url: string; source: string | null };
const linksOf = (item: Item): Link[] => item.links.map((l) => ({ ...l, url: safeUrl(l.url) })).filter((l): l is Link => l.url !== null);

// A title without its case and punctuation, to tell whether a card is one of the person's signature talks.
const plain = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const gives = (card: Card, talk: string): boolean => {
  const want = plain(talk);
  return want.length >= 4 && everyItem(card).some((i) => i.kind !== 'article' && plain(i.title).includes(want));
};

// An episode of another organization's podcast that has a video on YouTube and no audio file: its card plays the
// video, as a recording's card does (Christina, November 24, 2026, 6:29 pm; migration 0041). With an audio file it
// stays a podcast card with the player.
export function playsVideo(card: Card): boolean {
  const item = card.own ?? card.items[0];
  if (card.kind !== 'episode' || !item?.outside) return false;
  const media = mediaOf(item);
  return media.video && !media.audio;
}

// A podcast episode's card: the square artwork, the show and the date, the title linked to the episode's page,
// the person's pull quote, and the player. The player is the one on the site's episode pages (people.js draws
// it over the plain audio control, which is what a visitor without the script gets).
export function podcastCard(card: Card, opts: HubOptions): string {
  const item = card.own ?? card.items[0];
  if (!item) return '';
  const links = linksOf(item);
  const audio = links.find((l) => isAudio(l.url))?.url ?? null;
  const page = links.find((l) => !isAudio(l.url))?.url ?? null;
  const src = opts.pictureSrc(item);
  const quote = text(item.pull_quote);
  const role = roleText(item);
  const show = [card.label ? esc(card.label) : '', card.date ? `<time datetime="${esc(card.date)}">${esc(shortDate(card.date, true))}</time>` : ''].filter((x) => x !== '');
  const logo = !src ? opts.logoFor?.(item) ?? null : null;
  return `<li class="hb-pod"><div class="hb-pod-art">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : logo ? `<img class="hb-pod-logo" src="${esc(logo)}" alt="" loading="lazy">` : ''}</div><div class="hb-pod-body">
${show.length ? `<p class="hb-pod-show">${show.join(' <span aria-hidden="true">·</span> ')}</p>` : ''}
<h3 class="hb-pod-title">${typeSign('podcast_episode', 'Podcast episode')}${page ? `<a href="${esc(page)}">${esc(item.title)}</a>` : esc(item.title)}</h3>
${role ? `<p class="hb-pod-role">${esc(role)}</p>` : ''}
${quote ? `<blockquote class="hb-pod-quote"><p>${esc(quote)}</p></blockquote>` : ''}
${audio ? `<div class="hb-player"><audio controls preload="none" src="${esc(audio)}" aria-label="${esc(`Listen to ${item.title}`)}"></audio></div>` : ''}
</div></li>`;
}

// An article's card: the publication in the strip, the picture, the date and the title in bold. The card is one
// link to the article.
export function articleCard(item: Item, opts: HubOptions): string {
  const link = linksOf(item).find((l) => !isAudio(l.url)) ?? null;
  const publication = text(item.outside?.organization) ?? (item.appearance?.own && item.appearance.kind === 'article' ? text(item.appearance.label) : null) ?? (link ? sourceName(link) : '');
  const src = opts.pictureSrc(item);
  const size = item.image && src ? ` width="${Number(item.image.width) || 0}" height="${Number(item.image.height) || 0}"` : '';
  const on = dateOf(item);
  const inner = `<span class="tl-image"><span class="tl-strip">${esc(publication)}</span><span class="tl-picture">${src ? `<img class="tl-lead${isTall(item) ? ' tall' : ''}" src="${esc(src)}" alt="" loading="lazy"${size}>` : opts.logoFor?.(item) ? `<img class="tl-lead tl-logo" src="${esc(opts.logoFor(item) as string)}" alt="" loading="lazy">` : ''}</span></span>
${on ? `<span class="tl-date"><time datetime="${esc(on)}">${esc(shortDate(on, true))}</time></span>` : ''}
<b class="hb-art-title">${typeSign('article', 'Article')}${esc(item.title)}</b>`;
  return `<li class="tl-card k-article hb-art">${link ? `<a class="hb-art-link" href="${esc(link.url)}">${inner}</a>` : `<span class="hb-art-link">${inner}</span>`}</li>`;
}

const byNewest = (a: Item, b: Item): number => (dateOf(b) ?? '').localeCompare(dateOf(a) ?? '') || a.title.localeCompare(b.title);

const section = (id: string, heading: string, body: string): string => `<section class="hb-section" aria-labelledby="${id}"><h2 id="${id}">${esc(heading)}</h2>${body}</section>`;

// One line of a compact list: what it is, who with, when, and a line under it when there is one.
function row(main: string, rest: Array<string | null>, under: string | null = null): string {
  const more = rest.filter((x): x is string => x !== null && x !== '');
  return `<li><span class="hb-main">${main}</span>${more.length ? ` <span class="hb-rest">${more.map((x) => esc(x)).join(' <span aria-hidden="true">·</span> ')}</span>` : ''}${under ? `<span class="hb-about">${esc(under)}</span>` : ''}</li>`;
}

type Role = { organization: string | null; title: string | null; years: string | null; team: string | null; outcome: string | null };
const rolesOf = (value: unknown): Role[] =>
  records(value)
    .map((r) => ({ organization: text(r.organization), title: text(r.title), years: text(r.years), team: text(r.team_size), outcome: text(r.outcome) }))
    .filter((r) => r.organization !== null || r.title !== null);

// A list of roles: the organization, the title, the years, and the team size and the outcome where the page was
// given them (each is switched on role by role, migration 0023).
function rolesHtml(heading: string, value: unknown): string {
  const rows = rolesOf(value);
  if (rows.length === 0) return '';
  return `<div class="hb-group"><h3>${esc(heading)}</h3><ul class="hb-list">${rows.map((r) => row(`<b>${esc(r.organization ?? r.title ?? '')}</b>`, [r.organization ? r.title : null, r.years, r.team ? `Team of ${r.team}` : null], r.outcome)).join('')}</ul></div>`;
}

// The request form (R33): who is asking, for what, about what, when and where. One form for every kind of
// request the person is open to. Free text is its own field, apart from the rest.
function requestForm(action: string, name: string, siteName: string, open: Array<[string, string]>): string {
  const first = name.split(/\s+/)[0] ?? name;
  const field = (id: string, label: string, type = 'text', required = false, hint = ''): string =>
    `<p class="hb-field"><label for="rq-${id}">${esc(label)}${required ? '' : ' <span class="hb-optional">(optional)</span>'}</label><input id="rq-${id}" name="${id}" type="${type}"${required ? ' required' : ''} maxlength="200">${hint ? `<span class="hb-hint">${esc(hint)}</span>` : ''}</p>`;
  return `<form class="hb-request" method="post" action="${esc(action)}">
<fieldset><legend>What is the request about?</legend>${open.map(([key, label], i) => `<label class="hb-choice"><input type="radio" name="type" value="${esc(key)}"${i === 0 ? ' checked' : ''} required> ${esc(label)}</label>`).join('')}</fieldset>
<div class="hb-fields">
${field('name', 'Your name', 'text', true)}
${field('organization', 'Your organization', 'text', true)}
${field('email', 'Your email address', 'email', true, `Used to send you ${first}'s answer.`)}
${field('topic', 'The topic', 'text', true)}
${field('dates', 'The date or dates')}
${field('location', 'The place, or "virtual"')}
${field('fee', 'The fee or budget')}
${field('link', 'A link to the event or opportunity', 'url')}
</div>
<p class="hb-field"><label for="rq-message">Anything else ${esc(first)} should know <span class="hb-optional">(optional)</span></label><textarea id="rq-message" name="message" rows="4" maxlength="2000"></textarea></p>
<p class="hb-private">The request goes to ${esc(first)} through ${esc(siteName)}. ${esc(first)}'s email address and phone number stay private.</p>
<p><button class="button" type="submit">Send the request</button></p>
</form>`;
}

// The whole article of a person page in the hub layout.
export function hubBody(parts: HubParts, opts: HubOptions): string {
  const f = parts.fields;
  const location = text(f.location);
  const expertise = strings(f.expertise);
  const open = OPEN_TO.filter(([key]) => strings(f.open_to).includes(key));
  const action = safeUrl(opts.requestAction);
  const kit = safeUrl(opts.speakerKitHref);
  // The speaker kit and what the person is open to: in the header, and again under the last section. With a
  // request form, each thing the person is open to is a button that leads to it. Without one it is a label.
  const openLine = open.length
    ? `<p class="hb-open"><span class="hb-open-word">Open to</span> ${open.map(([key, label]) => (action ? `<a class="button" href="#requests" data-request="${esc(key)}">${esc(OPEN_BUTTON[key] ?? label)}</a>` : `<span class="hb-open-label">${esc(label)}</span>`)).join(' ')}</p>`
    : '';
  const actions = kit || openLine ? `<div class="hb-actions">${kit ? `<a class="button hb-kit-button" href="${esc(kit)}" download>Speaker kit</a>` : ''}${openLine}</div>` : '';
  const header = `<header class="person-header">
${parts.avatar}
<div class="person-intro">
<h1>${esc(parts.name)}</h1>
${parts.role ? `<p class="role-line">${esc(parts.role)}</p>` : ''}
${location ? `<p class="hb-location">${esc(location)}</p>` : ''}
</div>
${actions ? `<div class="hb-more">${actions}</div>` : ''}
</header>`;

  // The cards. Each event card is numbered so it has its own list view and ribbon.
  const cards = cardsOf(parts.items);
  const speaking = cards.filter((card) => card.kind === 'event');
  const podcasts = cards.filter((card) => card.kind === 'episode');
  const writing = cards.filter((card) => card.kind === 'article' && authored(card));
  // Articles and readouts that feature the person, wherever they are attached: the site's own, and the press.
  const about = parts.items.filter((item) => isArticle(item) && item.role === 'subject').sort(byNewest);
  const own = about.filter((item) => !item.outside);
  const press = about.filter((item) => !!item.outside);

  // Signature talks: sessions they can give again. A card of one of them says so, and the talk says how many
  // times it was given when that is more than once.
  const talks = records(f.signature_talks).map((t) => ({ title: text(t.title), description: text(t.description) })).filter((t): t is { title: string; description: string | null } => t.title !== null);
  const eventOpts: HubOptions = {
    ...opts,
    dateWithYear: true,
    cardNote: (card) => {
      const kind = (card.own ?? card.items[0])?.appearance?.event_type ?? '';
      return AUDIENCE[kind] ? `Audience ${AUDIENCE[kind]}` : null;
    },
    cardBadge: (card) => (talks.some((t) => gives(card, t.title)) ? 'Signature talk' : null),
  };
  let n = 0;
  const cardOf = (card: Card): string => {
    if (card.kind === 'episode' && !playsVideo(card)) return podcastCard(card, opts);
    const item = card.own ?? card.items[0];
    if (card.kind === 'article' && item) return articleCard(item, opts);
    n += 1;
    return cardHtml(card, n, eventOpts);
  };

  // A section the page was told to leave off is not written, whatever it would hold. The permission layer has
  // already left out what only that section uses. About is the baseline and is never left off.
  const off = new Set(parts.hidden ?? []);
  const sections: string[] = [];
  const add = (id: string, heading: string, content: string): void => {
    if (!off.has(id)) sections.push(section(id, heading, content));
  };

  // 2. About
  const bio = [
    ...parts.paragraphs.map((x) => `<p class="bio">${esc(x)}</p>`),
    parts.linkedin ? `<p class="links"><a class="button" href="${esc(parts.linkedin)}" rel="me">${esc(parts.name)} on LinkedIn</a></p>` : '',
  ].filter((x) => x !== '');
  if (bio.length) sections.push(section('about', 'About', bio.join('')));

  // 3. At a glance: the current role, two roles before it, industries, boards, where they are and their
  // languages. The current role and the location alone are the header again, so they do not make this strip.
  const practical = record(f.practical);
  const languages = strings(practical.languages);
  const roles = rolesOf(f.roles);
  const current = (r: Role): boolean => /to present$/.test(r.years ?? '') || (r.organization !== null && parts.role.toLowerCase().includes(r.organization.toLowerCase()));
  const before = roles.filter((r) => !current(r)).slice(0, 2).map((r) => [r.title, r.organization].filter((x) => x !== null).join(', '));
  const industries = strings(f.industries);
  const boards = [...new Set([...rolesOf(f.board_roles), ...rolesOf(f.advisory_roles)].map((r) => r.organization ?? r.title ?? ''))].filter((x) => x !== '').slice(0, 6);
  if (before.length || industries.length || boards.length || languages.length) {
    const glance = ([
      ['Current role', parts.role || null],
      ['Before that', before.join('; ') || null],
      ['Industries', industries.join(', ') || null],
      ['Boards and advisory roles', boards.join(', ') || null],
      ['Location', location],
      ['Languages', languages.join(', ') || null],
    ] as Array<[string, string | null]>).filter((d): d is [string, string] => d[1] !== null);
    add('glance', 'At a glance', `<dl class="hb-glance">${glance.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`);
  }

  // 4. Expertise: one line for each, and up to four topic tags.
  const topics = topicsOf(f, parts.items).slice(0, 4);
  if (expertise.length || topics.length) {
    const tags = topics.map((t) => {
      const href = safeUrl(opts.topicHref?.(t));
      return `<li>${href ? `<a href="${esc(href)}">${esc(t)}</a>` : esc(t)}</li>`;
    });
    add('expertise', expertise.length ? 'Expertise' : 'Topics', `${expertise.length ? `<ul class="hb-expertise">${expertise.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${tags.length ? `<ul class="hb-topics" aria-label="Topics">${tags.join('')}</ul>` : ''}`);
  }

  // 5. Featured: the pinned item by itself, and the person's own words from it. A pinned recording or article
  // that belongs to an appearance is a card of its own: its one line, its picture, and a ribbon that plays that
  // item and nothing else. Only when the pinned item is the one that stands for the event, the episode or the
  // article itself is Featured that whole card.
  const featured = record(parts.featured ?? f.featured);
  const pinned = cards.find((card) => everyItem(card).some((i) => i.item_id === featured.item_id));
  const pinnedItem = pinned ? everyItem(pinned).find((i) => i.item_id === featured.item_id) : undefined;
  if (pinned && pinnedItem) {
    const alone = (): string => {
      if (pinned.own?.item_id === pinnedItem.item_id) return cardOf(pinned);
      if (isArticle(pinnedItem)) return articleCard(pinnedItem, opts);
      n += 1;
      return cardHtml({ ...pinned, own: null, items: [pinnedItem] }, n, eventOpts);
    };
    const quotes = records(featured.quotes).map((q) => text(q.text)).filter((q): q is string => q !== null).slice(0, 2);
    add('featured', 'Featured', `<div class="hb-featured">${rowHtml([alone()], 'featured')}${quotes.length ? `<div class="hb-quotes">${quotes.map((q) => `<blockquote><p>${esc(q)}</p></blockquote>`).join('')}</div>` : ''}</div>`);
  }

  // 6 to 10. The cards, by kind of work.
  if (speaking.length) add('speaking', 'Speaking', rowHtml(speaking.map(cardOf), 'speaking'));
  if (podcasts.length) add('podcasts', 'Podcasts', rowHtml(podcasts.map(cardOf), 'podcasts'));
  if (writing.length) add('writing', 'Writing', rowHtml(writing.map(cardOf), 'writing'));
  if (own.length) add('news', 'Featured in AI Realized Now', rowHtml(own.map((item) => articleCard(item, opts)), 'articles'));
  if (press.length) add('press', 'In the news', rowHtml(press.map((item) => articleCard(item, opts)), 'press'));

  // 11. Signature talks
  if (talks.length) {
    add('talks', 'Signature talks', `<ul class="hb-list hb-talks">${talks.map((t) => {
      const times = speaking.filter((card) => gives(card, t.title)).length;
      return `<li><b>${esc(t.title)}</b>${times > 1 ? ` <span class="hb-rest">Given ${times} times.</span>` : ''}${t.description ? `<span class="hb-about">${esc(t.description)}</span>` : ''}</li>`;
    }).join('')}</ul>`);
  }

  // 12. Experience: three short lists, and where the rest is.
  const experience = [rolesHtml('Roles', f.roles), rolesHtml('Board roles', f.board_roles), rolesHtml('Advisory roles', f.advisory_roles)].filter((x) => x !== '');
  if (experience.length) add('experience', 'Experience', `<div class="hb-groups">${experience.join('')}</div>${parts.linkedin ? `<p class="hb-linkedin"><a href="${esc(parts.linkedin)}" rel="me">More on LinkedIn</a></p>` : ''}`);

  // 13. Education and recognition
  const education = records(f.education).map((e) => ({ what: text(e.credential), where: text(e.institution), year: text(e.year) })).filter((e) => e.what !== null || e.where !== null);
  const recognition = records(f.recognition).map((r) => ({ what: text(r.title), where: text(r.issuer), year: text(r.year) })).filter((r) => r.what !== null);
  const learned = [
    education.length ? `<div class="hb-group"><h3>Education</h3><ul class="hb-list">${education.map((e) => row(`<b>${esc(e.what ?? e.where ?? '')}</b>`, [e.what ? e.where : null, e.year])).join('')}</ul></div>` : '',
    recognition.length ? `<div class="hb-group"><h3>Recognition</h3><ul class="hb-list">${recognition.map((r) => row(`<b>${esc(r.what ?? '')}</b>`, [r.where, r.year])).join('')}</ul></div>` : '',
  ].filter((x) => x !== '');
  if (learned.length) add('education', 'Education and recognition', `<div class="hb-groups">${learned.join('')}</div>`);

  // 14. What people say: up to three quotes about the person. The page is sent only the ones whose person
  // quoted agreed (migration 0023).
  const said = records(f.what_people_say).map((q) => ({ quote: text(q.quote), name: text(q.name), title: text(q.title), relationship: text(q.relationship) })).filter((q): q is { quote: string; name: string; title: string | null; relationship: string | null } => q.quote !== null && q.name !== null).slice(0, 3);
  if (said.length) {
    add('said', 'What people say', `<ul class="hb-said">${said.map((q) => `<li><blockquote><p>${esc(q.quote)}</p></blockquote><p class="hb-said-by"><b>${esc(q.name)}</b>${q.title ? `, ${esc(q.title)}` : ''}${q.relationship ? ` <span class="hb-rest">${esc(q.relationship)}</span>` : ''}</p></li>`).join('')}</ul>`);
  }

  // 15. Practical details. Where the person is based is the header's location, said again here beside the rest.
  // The location alone does not make this section.
  const formats = strings(practical.formats).map((x) => FORMATS[x]).filter((x): x is string => x !== undefined);
  const rest = ([
    ['Takes part', formats.length > 1 ? 'In person and virtual' : (formats[0] ?? null)],
    ['Travel', text(practical.travel)],
    ['Languages', languages.join(', ') || null],
  ] as Array<[string, string | null]>).filter((d): d is [string, string] => d[1] !== null);
  if (rest.length) {
    const shown: Array<[string, string]> = [...(location ? [['Based in', location] as [string, string]] : []), ...rest];
    add('details', 'Practical details', `<dl class="hb-details">${shown.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`);
  }

  // 16. Requests: one form, for what the person is open to.
  if (action && open.length) add('requests', 'Requests', requestForm(action, parts.name, parts.siteName, open));

  return `<article class="person hub">
${header}
${sections.length ? `<div class="person-body">\n${sections.join('\n')}\n${actions ? `<div class="hb-closing">${actions}</div>` : ''}\n</div>` : ''}
</article>`;
}
