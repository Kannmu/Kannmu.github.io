// Cloudflare serves this representation before its browser HTML optimizations.
const offlineDocumentType = 'application/vnd.kannmu.offline-html';
const offlineDocument = {
  request(url) {
    return new Request(url, {
      cache: 'reload', mode: 'same-origin', credentials: 'omit',
      headers: { Accept: offlineDocumentType },
    });
  },
  async match(cache, url, { online = false } = {}) {
    const response = await cache.match(offlineDocument.request(url));
    const type = response?.headers.get('Content-Type')?.split(';')[0];
    if (type !== offlineDocumentType && type !== 'text/html') return response;
    const headers = new Headers(response.headers);
    for (const name of ['Content-Encoding', 'Content-Length', 'Content-Digest', 'ETag', 'Link', 'Speculation-Rules']) headers.delete(name);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    // Pages that prefer their installed shell can still load advertising while online.
    const body = online ? response.body : (await response.text())
      .replace(/<script\b(?=[^>]*\sdata-online-only(?:\s|>))[^>]*>[\s\S]*?<\/script\s*>/gi, '');
    return new Response(body, { status: response.status, headers });
  },
};
