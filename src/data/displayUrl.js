/** A URL as an address bar would show it: no scheme, trailing slash or query. */
export function toDisplayUrl(url) {
  return url.replace('https://', '').replace(/\/?(\?.*)?$/, '');
}
