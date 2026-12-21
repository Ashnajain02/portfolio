const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
};

/** Decodes in a single pass, so `&amp;lt;` correctly becomes `&lt;` and not `<`. */
function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (match, hex, dec, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? match;
    const code = hex ? parseInt(hex, 16) : parseInt(dec, 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

/** Strips HTML down to readable text, keeping paragraph breaks and list bullets. */
export function htmlToText(html: string): string {
  const withoutTags = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    // Before the general block rule, which would swallow the <li>
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/?(p|div|br|h[1-6]|li|ul|ol|tr|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  return decodeEntities(withoutTags)
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/(^|\n)- ?\n+/g, '$1- ') // <li><p>text</p></li>
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
