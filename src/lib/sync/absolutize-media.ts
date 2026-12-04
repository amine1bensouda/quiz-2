import { SITE_URL } from '@/lib/constants';

function origin(): string {
  return SITE_URL.replace(/\/$/, '');
}

/** Turn a local upload path into a public URL on this site. */
export function absolutizeMediaUrl(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `${origin()}${trimmed}`;
  return trimmed;
}

const LOCAL_MEDIA_SRC =
  /(\s(?:src|href)=["'])(\/(?:api\/media\/|uploads\/|wp-content\/uploads\/)[^"']+)(["'])/gi;

/** Rewrite local image paths inside question HTML so the other site can load them. */
export function absolutizeHtmlMedia(html: string | null | undefined): string | null {
  if (html == null) return null;
  if (!html) return html;
  return html.replace(LOCAL_MEDIA_SRC, (_match, before, path, after) => {
    return `${before}${origin()}${path}${after}`;
  });
}
