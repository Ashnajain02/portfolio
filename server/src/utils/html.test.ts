import { describe, it, expect } from 'vitest';
import { htmlToText } from './html.js';

describe('htmlToText', () => {
  it('keeps list items as bullets', () => {
    expect(htmlToText('<ul><li>One</li><li><p>Two</p></li></ul>')).toBe('- One\n\n- Two');
  });

  it('decodes named and numeric entities exactly once', () => {
    expect(htmlToText('It&rsquo;s &#8212; &#x27;ok&#x27; &amp;lt;')).toBe("It’s — 'ok' &lt;");
  });

  it('drops scripts, styles and tags', () => {
    expect(htmlToText('<style>a{}</style><script>x()</script><b>Hi</b>')).toBe('Hi');
  });
});
