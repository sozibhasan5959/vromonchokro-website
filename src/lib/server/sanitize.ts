import 'server-only';
import sanitizeHtml from 'sanitize-html';

// Allow-list for rich text from the admin editor. Scripts, styles, event handlers and iframes other than YouTube/Facebook are stripped.
const options: sanitizeHtml.IOptions = {
  allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'ul', 'ol', 'li', 'a', 'img',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption', 'iframe', 'code', 'pre', 'span'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
    iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'title', 'loading'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'www.facebook.com', 'www.google.com'],
  transformTags: {
    a: (tagName, attribs) => {
      const external = /^https?:\/\//.test(attribs.href || '') && !(attribs.href || '').includes('vromonchokro.com');
      return { tagName, attribs: external ? { ...attribs, target: '_blank', rel: 'noopener noreferrer' } : attribs };
    },
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
  },
  // Images may only be relative (our own uploads) or https
  exclusiveFilter: (frame) => frame.tag === 'img' && !!frame.attribs.src && !/^(\/|https:\/\/)/.test(frame.attribs.src),
};

export function cleanHtml(dirty: string | null | undefined): string | null {
  if (!dirty) return null;
  const out = sanitizeHtml(dirty, options).trim();
  return out || null;
}

/** Plain text only (for titles, names, notes). */
export function cleanText(dirty: unknown, max = 5000): string {
  if (dirty === null || dirty === undefined) return '';
  return sanitizeHtml(String(dirty), { allowedTags: [], allowedAttributes: {} }).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim().slice(0, max);
}
