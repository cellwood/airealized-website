// What the page templates share: escaping, safe links, the plain words for a role, a kind and a source, dates,
// and the player. Pure functions with no network and no files.

// The event, episode or article an item belongs to, as the API gives it with the item.
export type Appearance = {
  work_id: string;
  kind: string; // event, episode or article
  title: string;
  published_on: string | null;
  event_type?: string | null; // summit, salon, roundtable or workshop
  month_only?: boolean | null; // only the month of the date is known (migration 0030)
  audience?: { low?: number | null; high?: number | null } | null; // an event's audience range (migration 0030)
  label?: string | null; // what the source is called: "AI Realized Summit", "AI Realized Podcast"
  topics?: string[] | null; // the topics of this person's appearance
  own?: boolean; // whether the item stands for the event, episode or article itself
};

export type Item = {
  item_id: string;
  kind: string;
  title: string;
  published_on: string | null;
  role: string;
  roles?: string[] | null; // every role the person had, when the item belongs to an appearance record
  role_label?: string | null; // the role in the partner organization's own words, when it set them
  links: Array<{ url: string; source: string | null }>;
  short_title?: string | null; // the title a card shows, when one is set
  topics?: string[] | null;
  // The size of the Platform's own copy of the item's picture. With "still" it is this person's own still of the
  // recording (migration 0040), fetched at /v1/stills/{still} in place of the item's picture.
  image?: { width: number; height: number; still?: string } | null;
  pull_quote?: string | null; // the person's own words from a podcast episode, one line (migration 0023)
  start?: number | null; // the second of a recording at which this person starts speaking (migration 0030)
  month_only?: boolean | null; // only the month of the item's date is known (migration 0030)
  outside?: { organization?: string | null } | null; // the organization an outside item is from (migration 0024)
  transcript?: { slug?: string | null } | null; // where the recording's published transcript is (migration 0029)
  page?: { slug?: string | null } | null; // where the recording's own page is, with or without a transcript (migration 0044)
  appearance?: Appearance | null;
};

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c] as string);

export const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

// Only ordinary web links are ever written into a page.
export function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export const ROLE: Record<string, string> = {
  keynote: 'Keynote speaker', speaker: 'Speaker', panelist: 'Panelist', moderator: 'Moderator', presenter: 'Presenter', host: 'Host', guest: 'Guest',
  // "subject" is someone an article or a readout features without having written it.
  author: 'Author', subject: 'Featured in',
};
export const KIND: Record<string, string> = {
  talk: 'Talk', panel: 'Panel', podcast_episode: 'Podcast episode', article: 'Article', video: 'Video', clip: 'Clip', quote: 'Quote',
  event: 'Event',
};
// A small sign for each kind of item, so the kinds are told apart at a glance (her note of December 3, 2026, from a
// professional's review of his page; approved for every person page that day at 6:00 pm, spec decision 54). Each
// is drawn here in one stroke weight, in the color of the text around it, and loads nothing. A kind with no sign of
// its own has none.
const sign = (paths: string): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
export const TYPE_SIGN: Record<string, string> = {
  // A speaker behind a lectern.
  talk: sign('<circle cx="12" cy="5.5" r="2.6"/><path d="M5 11.5h14l-1.7 9.5H6.7z"/><path d="M9.5 15.5h5"/>'),
  // Three people behind a table.
  panel: sign('<circle cx="5.5" cy="7.5" r="2.1"/><circle cx="12" cy="6.5" r="2.1"/><circle cx="18.5" cy="7.5" r="2.1"/><path d="M2.5 13.5h19v6.5h-19z"/>'),
  // Headphones.
  podcast_episode: sign('<path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3"/><rect x="3" y="14" width="4.4" height="6.5" rx="1.6"/><rect x="16.6" y="14" width="4.4" height="6.5" rx="1.6"/>'),
  // A page with its corner folded and two lines of text.
  article: sign('<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19"/><path d="M9 12.5h7M9 16.5h7"/>'),
  // A screen with a play mark.
  video: sign('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.2v5.6l5-2.8z"/>'),
  // A strip of film.
  clip: sign('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3 9.7h4.5M3 14.3h4.5M16.5 9.7H21M16.5 14.3H21"/>'),
  // A page of a calendar.
  event: sign('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  // A medal on its ribbon.
  award: sign('<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21l5-2.6 5 2.6-1.6-7.6"/>'),
  // A document with a seal: a patent, as a line of "Recognition" (her note of December 3, 2026, 6:00 pm).
  patent: sign('<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 7.5h7M8.5 11h7"/><circle cx="14.6" cy="16.2" r="2"/>'),
};
// The sign of a kind, in front of an item's line. Where the line does not say the kind in words, "said" gives the
// words to a screen reader.
export const typeSign = (kind: string, said: string | null = null): string =>
  TYPE_SIGN[kind] ? `<span class="ty ty-${kind.replace(/[^a-z]/g, '-')}">${TYPE_SIGN[kind]}${said ? `<span class="tl-sr">${esc(said)}: </span>` : ''}</span>` : '';

// "partner_article" is something AI Realized published that is attached to an appearance: a readout, an article.
export const SOURCE: Record<string, string> = { redcircle: 'AI Realized Podcast', youtube: 'YouTube', substack: 'AI Realized Now', partner_work: 'AI Realized', partner_article: 'AI Realized' };

// The person's role in an item, in plain words: the wording set on the appearance record when there is one,
// otherwise every role they had ("Speaker and moderator").
export function roleText(item: Item): string {
  const worded = text(item.role_label);
  if (worded) return worded;
  const roles = Array.isArray(item.roles) && item.roles.length > 0 ? item.roles : [item.role];
  const names = roles.map((r, i) => (i === 0 ? (ROLE[r] ?? r) : (ROLE[r] ?? r).toLowerCase()));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');
}

export function sourceName(link: { url: string; source: string | null }): string {
  if (link.source && SOURCE[link.source]) return SOURCE[link.source] as string;
  return new URL(link.url).hostname.replace(/^www\./, '');
}

// A date as the kit carries it: a day (2026-05-04), or a month alone (2026-05) when only the month is known.
export const dayOrMonth = (day: string | null | undefined, monthOnly: unknown): string | null =>
  !day ? null : monthOnly === true && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.slice(0, 7) : day;

export function longDate(day: string): string {
  if (/^\d{4}-\d{2}$/.test(day)) {
    const m = new Date(`${day}-01T00:00:00Z`);
    return Number.isNaN(m.getTime()) ? day : new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(m);
  }
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(d);
}

// The identifier of the video a YouTube address points at, or null for any other address.
export function youtubeVideo(url: string): string | null {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1) : host.endsWith('youtube.com') ? u.searchParams.get('v') : null;
  return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
}

export const isAudio = (url: string): boolean => /\.(mp3|m4a)$/i.test(new URL(url).pathname);

// Media plays in place, from where it is hosted (R73). Nothing loads until the visitor opens it.
// The picture in front of a video is one of three things. Left out: YouTube's own picture of the video, loaded
// from YouTube (the list layout). An address: the Platform's own copy of the picture (the timeline layout).
// null: no picture at all, so nothing is loaded from the source site.
// The second a recording opens at for this person, when it is not its start.
export const startOf = (item: { start?: number | null }): number | null =>
  typeof item.start === 'number' && Number.isInteger(item.start) && item.start > 0 && item.start < 86400 ? item.start : null;

// The play button of a video, the same on a talk page, in a list and on a card: a white triangle on a dark
// translucent circle in the middle of the picture, as video players show it (her note of December 2, 2026). Its
// name is for screen readers and is not shown. What is clicked is the whole picture the button sits in.
export const PLAY_BUTTON =
  '<span class="play-button"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg><span class="tl-sr">Play the video</span></span>';

export function player(url: string, title: string, picture?: string | null, start?: number | null): string {
  const id = youtubeVideo(url);
  const at = startOf({ start });
  if (id) {
    // The video itself loads only when the visitor opens it, in YouTube's no-cookie player. YouTube's player
    // refuses to start ("Error 153") unless the frame's request says which site embeds it, so the frame states the
    // site and nothing more: the origin, never the page's address. That holds whatever referrer rule the page
    // itself is served with, so a preview whose address holds a token still passes on no part of that address.
    const thumb =
      picture === undefined
        ? `<img class="thumb" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360">`
        : picture === null
          ? '<span class="thumb none"></span>'
          : `<img class="thumb" src="${esc(picture)}" alt="" loading="lazy">`;
    // Opening it starts the video: the frame's address asks the player to play at once, and the frame is allowed
    // to. Where a browser lets no page start a video with its sound on, the visitor presses YouTube's own play
    // button in the frame. The frame is not loaded while it is closed, so nothing plays before the click.
    const ask = ['autoplay=1', at ? `start=${at}` : ''].filter((x) => x !== '').join('&');
    return `<details class="player"><summary>${thumb}${PLAY_BUTTON}</summary><iframe src="https://www.youtube-nocookie.com/embed/${id}?${ask}" title="${esc(title)}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></details>`;
  }
  if (isAudio(url)) {
    return `<audio class="player" controls preload="none" src="${esc(url)}" aria-label="${esc(`Listen to ${title}`)}"></audio>`;
  }
  return '';
}

// The date of an item. The item that stands for an episode, an event or an article takes the work's own date
// when it has none of its own: an episode's release date is kept on the episode, read from the podcast feed.
export const dateOf = (item: Item): string | null =>
  dayOrMonth(text(item.published_on), item.month_only) ?? (item.appearance?.own ? dayOrMonth(text(item.appearance.published_on), item.appearance.month_only) : null);

// What an item can play in place: a video, audio, both or neither.
export function mediaOf(item: Item): { video: boolean; audio: boolean } {
  const urls = item.links.map((l) => safeUrl(l.url)).filter((u): u is string => u !== null);
  return { video: urls.some((u) => youtubeVideo(u) !== null), audio: urls.some(isAudio) };
}

// Whether an item has something that plays in place.
export function plays(item: Item): boolean {
  return item.links.some((l) => {
    const url = safeUrl(l.url);
    return url !== null && player(url, item.title) !== '';
  });
}
