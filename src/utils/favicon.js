// Tab icon helper. setFavicon(url) swaps the page icon; no url = the AapnaEstore icon.
export const PLATFORM_FAVICON = '/favicon.png';

export function setFavicon(url) {
  const href = (typeof url === 'string' && /^(https:\/\/|\/)/.test(url.trim())) ? url.trim() : PLATFORM_FAVICON;
  ['icon', 'apple-touch-icon'].forEach((rel) => {
    let el = document.head.querySelector(`link[rel="${rel}"]`);
    if (!el) { el = document.createElement('link'); el.setAttribute('rel', rel); document.head.appendChild(el); }
    el.removeAttribute('type');
    if (el.getAttribute('href') !== href) el.setAttribute('href', href);
  });
}

// The store's own favicon, else its logo, else the AapnaEstore icon.
export const storeFaviconFrom = (store) => {
  const b = (store && store.config && store.config.brand) || {};
  return b.faviconUrl || b.logoUrl || (store && store.logoUrl) || null;
};
