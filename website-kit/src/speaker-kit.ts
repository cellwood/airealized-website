// The speaker kit of a person page (Christina's design of November 19, 2026): the approved short bio, the approved
// long bio and the headshot, in one file an organizer can download.
//
// Its only input is what the permission layer returned for the display set "speaker_kit", so it holds nothing the
// person's record does not show. A person has a kit once their long bio is shown: without one there is no kit and
// the page has no button for it.
import { zip } from './zip.ts';
import type { ZipEntry } from './zip.ts';

export type KitPhoto = { data: Uint8Array; contentType: string };

const EXTENSION: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);
// A text file with its paragraphs kept, in the line endings every editor reads.
const file = (text: string): Uint8Array => Buffer.from(`${text.replace(/\r\n?/g, '\n')}\n`, 'utf8');

export function hasSpeakerKit(fields: Record<string, unknown>): boolean {
  return words(fields.bio_long) !== null;
}

// The entries are named for the person's page address, so a downloaded kit says whose it is.
export function speakerKit(slug: string, fields: Record<string, unknown>, photo: KitPhoto | null, at: Date = new Date()): Buffer | null {
  const long = words(fields.bio_long);
  if (!long) return null;
  const short = words(fields.bio);
  const entries: ZipEntry[] = [];
  if (short) entries.push({ name: `${slug}-short-bio.txt`, data: file(short) });
  entries.push({ name: `${slug}-long-bio.txt`, data: file(long) });
  const extension = photo ? EXTENSION[photo.contentType] : undefined;
  if (photo && extension) entries.push({ name: `${slug}-headshot.${extension}`, data: photo.data });
  return zip(entries, at);
}
