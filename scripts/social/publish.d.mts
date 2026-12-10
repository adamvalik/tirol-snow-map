export const TYPES: readonly string[];
export interface PublishPlan {
  type: 'picture' | 'carousel' | 'reel' | 'story';
  files: string[];
  cover?: string;
  audio?: string;
  at?: string;
}
export interface ParsedPost {
  plan: PublishPlan;
  caption: string;
  altText: Record<string, string>;
  posted: boolean;
}
export function section(markdown: string, title: string): string | null;
export function codeBlocks(markdown: string): string[];
export function parsePost(markdown: string): ParsedPost;
export function mediaUrl(site: string, folder: string, file: string): string;
export function localTime(date: Date): string;
export function recordPosted(
  markdown: string,
  posted: { date: Date; permalink: string; id: string; runUrl?: string },
): string;
