// Builds the person pages of the website from the Platform's API (architecture 8.2, method A).
// It runs inside the website's own build, after the rest of the site is built, and writes into the build output:
//   {out}/people/index.html                the list of live person pages
//   {out}/people/{address}/index.html      one person page
//   {out}/people/{address}/photo.jpg       the photo, when the page shows one
//   {out}/people/{address}/img/{item}.jpg  the Platform's copy of an item's picture (the timeline layout)
//   {out}/people/{address}/speaker-kit.zip the short bio, the long bio and the headshot (the hub layout, for a
//                                          person whose long bio is shown)
//   {out}/people/sitemap.xml               every person page address, and every transcript page address
//   {out}/talks/{address}/index.html       one recording's page (migrations 0029 and 0044): a talk's or a panel's
//                                          page, with its transcript and pull quotes when it has them, for each
//                                          recording of a person with a live page whose page is published
//   {out}/people/people.css                the stylesheet, with site-style.css and fonts/ beside it
// Nothing from a profile is written anywhere else, committed, cached between builds, or printed. The log holds
// counts only. Every run starts from an empty people folder and an empty talks folder, so a page that is no longer
// live, or a transcript that is no longer published, is gone.
//
// Environment when run as a command:
//   PLATFORM_API_URL      https://api.airealized.org
//   PLATFORM_SITE_KEY     the site's key, a repository secret
//   SITE_BASE_URL         https://airealized.org
//   PRIVACY_POLICY_URL    the address of the privacy policy
//   SITE_HOME_URL         where the site's name in the header leads (optional; the current AI Realized site until it moves)
//   OUT_DIR               the build output folder
//   PEOPLE_LAYOUT         "list", "timeline", "hub" or "speaker" (optional; the kit's own default when left out)
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KIT_ASSETS, kitAssetUrl } from './assets.ts';
import { AI_REALIZED, DEFAULT_LAYOUT, TALKS_PATH, personUrl, renderPeopleList, renderPersonPage, renderSitemap, renderTalkPage } from './render.ts';
import type { Layout, Person, SiteConfig, Talk } from './render.ts';
import { speakerKit } from './speaker-kit.ts';
import type { KitPhoto } from './speaker-kit.ts';

export type BuildOptions = { apiUrl: string; siteKey: string; outDir: string; config: SiteConfig; layout?: Layout };
export type BuildResult = { pages: number; photos: number; photos_unavailable: number; pictures: number; pictures_unavailable: number; speaker_kits: number; gone_during_build: number; talks: number };

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TALK = /^[a-z0-9][a-z0-9-]{0,79}$/;
const ITEM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function buildPeople(opts: BuildOptions): Promise<BuildResult> {
  const { config } = opts;
  const api = opts.apiUrl.replace(/\/+$/, '');
  const call = (path: string) =>
    fetch(api + path, { headers: { Authorization: `Bearer ${opts.siteKey}` }, signal: AbortSignal.timeout(20_000) });

  const listRes = await call('/v1/people?set=people_list');
  // If the list cannot be read the build stops, and the site keeps what it last published.
  if (!listRes.ok) throw new Error(`the Platform answered ${listRes.status} for the list of people`);
  const listed = ((await listRes.json()) as { people: Person[] }).people.filter((p) => SLUG.test(p.slug));

  const peopleDir = join(opts.outDir, config.peoplePath.replace(/^\/+/, ''));
  await rm(peopleDir, { recursive: true, force: true });
  await mkdir(peopleDir, { recursive: true });

  const layout = opts.layout ?? DEFAULT_LAYOUT;
  const result: BuildResult = { pages: 0, photos: 0, photos_unavailable: 0, pictures: 0, pictures_unavailable: 0, speaker_kits: 0, gone_during_build: 0, talks: 0 };
  const cards: Array<{ person: Person; photoSrc: string | null }> = [];
  const slugs: string[] = [];

  for (const entry of listed) {
    const dir = join(peopleDir, entry.slug);
    await mkdir(dir, { recursive: true });

    // The photo first, so the page and its structured data can state the photo's address.
    let photoFile: string | null = null;
    let headshot: KitPhoto | null = null;
    const media = (entry.fields.photo as { media_id?: string } | undefined)?.media_id;
    if (media) {
      const res = await call(`/v1/photos/${media}`);
      const contentType = res.headers.get('content-type') ?? '';
      const ext = EXT[contentType];
      if (res.ok && ext) {
        photoFile = `photo.${ext}`;
        headshot = { data: Buffer.from(await res.arrayBuffer()), contentType };
        await writeFile(join(dir, photoFile), headshot.data);
        result.photos += 1;
      } else {
        result.photos_unavailable += 1; // the page shows initials, and the count is reported
      }
    }

    const url = personUrl(config, entry.slug);
    // Version 3 (the speaker layout) asks for the one placement that serves the public view and the event organizer
    // view for now.
    const query = new URLSearchParams({ set: layout === 'speaker' ? 'person_speaker' : layout === 'hub' ? 'person_hub' : 'person_page', page_url: url });
    if (photoFile) query.set('image_url', url + photoFile);
    let res = await call(`/v1/people/${entry.slug}?${query}`);
    if (res.status === 404 && (layout === 'hub' || layout === 'speaker')) {
      // The hub asks for its own display set, which also carries the details a person supplied. A site that does
      // not have that set yet is built from what today's page is sent.
      query.set('set', 'person_page');
      res = await call(`/v1/people/${entry.slug}?${query}`);
    }
    if (res.status === 404) {
      // Hidden or removed between the list and this call: the page is not built.
      await rm(dir, { recursive: true, force: true });
      result.gone_during_build += 1;
      continue;
    }
    if (!res.ok) throw new Error(`the Platform answered ${res.status} for a person page`);
    const { person, structured_data, takes_invitations, invitation_greeting } = (await res.json()) as { person: Person; structured_data: unknown; takes_invitations?: boolean; invitation_greeting?: string | null };

    // The timeline's pictures: the Platform's own copy of each item's picture, written beside the page, so the
    // page loads nothing from the site a picture first came from. A picture that cannot be had leaves a plain block.
    const pictures = new Map<string, string>();
    if (layout !== 'list') {
      for (const item of person.items ?? []) {
        if (!item.image || !ITEM_ID.test(item.item_id) || pictures.has(item.item_id)) continue;
        // This person's own still of a recording, where one is approved (migration 0040), in place of the item's picture.
        const still = typeof item.image.still === 'string' && ITEM_ID.test(item.image.still) ? item.image.still : null;
        const got = await call(still ? `/v1/stills/${still}` : `/v1/images/${item.item_id}`);
        const ext = EXT[got.headers.get('content-type') ?? ''];
        if (got.ok && ext) {
          await mkdir(join(dir, 'img'), { recursive: true });
          await writeFile(join(dir, 'img', `${item.item_id}.${ext}`), Buffer.from(await got.arrayBuffer()));
          pictures.set(item.item_id, `img/${item.item_id}.${ext}`);
          result.pictures += 1;
        } else {
          result.pictures_unavailable += 1;
        }
      }
    }
    // The speaker kit, for the hub: what the display set "speaker_kit" returns for this person, as one file
    // beside the page. A person whose long bio is not shown has no kit, and the page has no button for it.
    let speakerKitHref: string | null = null;
    if (layout === 'hub' || layout === 'speaker') {
      const kitRes = await call(`/v1/people/${entry.slug}?set=speaker_kit`);
      const kit = kitRes.ok ? speakerKit(entry.slug, ((await kitRes.json()) as { person: Person }).person.fields, headshot) : null;
      if (kit) {
        await writeFile(join(dir, 'speaker-kit.zip'), kit);
        speakerKitHref = `${url}speaker-kit.zip`;
        result.speaker_kits += 1;
      }
    }
    // The logos of "Spoken at" (version 3): the Platform's own copy of each, written beside the page like a picture.
    const logos = new Map<string, string>();
    if (layout === 'speaker') {
      for (const logo of Object.values(person.logos ?? {})) {
        if (!logo.id || !ITEM_ID.test(logo.id) || logos.has(logo.id)) continue;
        const got = await call(`/v1/logos/${logo.id}`);
        const ext = EXT[got.headers.get('content-type') ?? ''];
        if (got.ok && ext) {
          await mkdir(join(dir, 'img'), { recursive: true });
          await writeFile(join(dir, 'img', `logo-${logo.id}.${ext}`), Buffer.from(await got.arrayBuffer()));
          logos.set(logo.id, `img/logo-${logo.id}.${ext}`);
        }
      }
    }
    await writeFile(join(dir, 'index.html'), renderPersonPage(person, structured_data, config, photoFile, { layout, pictureSrc: (item) => pictures.get(item.item_id) ?? null, speakerKitHref, logoSrc: (logo) => logos.get(logo) ?? null, otherAction: layout === 'speaker' ? `${api}/other/${entry.slug}` : null, invite: layout === 'speaker' && takes_invitations === true ? { action: `${api}/invitations/send/${entry.slug}`, greeting: typeof invitation_greeting === 'string' ? invitation_greeting : null } : null }));
    cards.push({ person: entry, photoSrc: photoFile ? `${config.peoplePath}/${entry.slug}/${photoFile}` : null });
    slugs.push(entry.slug);
    result.pages += 1;
  }

  await writeFile(join(peopleDir, 'index.html'), renderPeopleList(cards, config));
  // The pages of recordings (migrations 0029 and 0044). The Platform lists only a page that is public and whose
  // recording is on a live person page: a talk's or a panel's page with or without its transcript, and a clip's
  // page with its transcript. An older Platform has no such list, and the site is then built without them.
  const talksDir = join(opts.outDir, TALKS_PATH.replace(/^\/+/, ''));
  await rm(talksDir, { recursive: true, force: true });
  const talks: string[] = [];
  const talkList = await call('/v1/talks');
  if (talkList.ok) {
    const listedTalks = ((await talkList.json()) as { talks?: Array<{ slug?: string }> }).talks ?? [];
    const faces = new Map(cards.map((c) => [c.person.slug, { photoSrc: c.photoSrc, photo: (c.person.fields.photo as { frame?: unknown } | undefined) ?? null }]));
    for (const entry of listedTalks) {
      if (typeof entry.slug !== 'string' || !TALK.test(entry.slug)) continue;
      const got = await call(`/v1/talks/${entry.slug}`);
      if (!got.ok) continue; // unpublished, or its page went, between the list and this call
      const talk = ((await got.json()) as { talk?: Talk }).talk;
      if (!talk || typeof talk.title !== 'string' || talk.title === '') continue;
      await mkdir(join(talksDir, entry.slug), { recursive: true });
      // The picture in front of the player: the Platform's own copy of the picture of the video, written beside
      // the page (migration 0046). Without one the player has a plain block in front, and nothing loads from YouTube
      // until the visitor opens it.
      let pictureSrc: string | null = null;
      if (talk.picture === true) {
        const pic = await call(`/v1/talks/${entry.slug}/picture`);
        const ext = EXT[pic.headers.get('content-type') ?? ''];
        if (pic.ok && ext) {
          await writeFile(join(talksDir, entry.slug, `picture.${ext}`), Buffer.from(await pic.arrayBuffer()));
          pictureSrc = `picture.${ext}`;
          result.pictures += 1;
        } else {
          result.pictures_unavailable += 1;
        }
      }
      // The "Speakers" list (migration 0048): a speaker with a page on the site has the photo that page was just
      // built with, from that page's own folder, and its framing. Anyone else has initials.
      const people = (talk.people ?? []).map((p) => {
        const face = typeof p.slug === 'string' ? faces.get(p.slug) : undefined;
        return { ...p, photo_src: face?.photoSrc ?? null, photo: face?.photo ?? null };
      });
      await writeFile(join(talksDir, entry.slug, 'index.html'), renderTalkPage({ ...talk, people, slug: entry.slug, picture_src: pictureSrc }, config));
      talks.push(entry.slug);
      result.talks += 1;
    }
  }
  await writeFile(join(peopleDir, 'sitemap.xml'), renderSitemap(config, slugs, talks));
  // The stylesheets, the font files and the font's license, beside each other as the stylesheet expects.
  for (const name of Object.keys(KIT_ASSETS)) {
    await mkdir(dirname(join(peopleDir, name)), { recursive: true });
    await copyFile(fileURLToPath(kitAssetUrl(name)), join(peopleDir, name));
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const need = (name: string): string => {
    const v = process.env[name];
    if (!v) throw new Error(`${name} is not set`);
    return v;
  };
  const result = await buildPeople({
    apiUrl: need('PLATFORM_API_URL'),
    siteKey: need('PLATFORM_SITE_KEY'),
    outDir: need('OUT_DIR'),
    config: {
      ...AI_REALIZED,
      siteName: process.env.SITE_NAME ?? AI_REALIZED.siteName,
      homeUrl: process.env.SITE_HOME_URL ?? AI_REALIZED.homeUrl,
      siteBaseUrl: need('SITE_BASE_URL').replace(/\/+$/, ''),
      peoplePath: process.env.PEOPLE_PATH ?? '/people',
      privacyPolicyUrl: need('PRIVACY_POLICY_URL'),
    },
    layout: process.env.PEOPLE_LAYOUT === 'timeline' ? 'timeline' : process.env.PEOPLE_LAYOUT === 'list' ? 'list' : process.env.PEOPLE_LAYOUT === 'hub' ? 'hub' : process.env.PEOPLE_LAYOUT === 'speaker' ? 'speaker' : undefined,
  });
  console.log(JSON.stringify(result));
}
