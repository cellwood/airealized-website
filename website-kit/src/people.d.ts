// The parts of people.js that hold no page, for the tests. The script itself is plain JavaScript, served as it is.
export const PICTURE_SECONDS: number;
export const LISTENING: string;
export function step(index: number, count: number, direction: number): number;
export function playerAddress(video: string, origin: string, start?: string | number | null): string | null;
export function command(func: string): string;
export function readPlayer(data: unknown): { ended: boolean; time: number | null; duration: number | null } | null;
export function tap(x: number, width: number): -1 | 1;
export function swipe(dx: number, dy: number): 'next' | 'previous' | 'close' | null;
export function clock(seconds: number): string;
export function waveHeights(seed: string, count: number): number[];

export const EVENT_FIELDS: string[];
export function eventDetails(values: unknown): Record<string, string>;
