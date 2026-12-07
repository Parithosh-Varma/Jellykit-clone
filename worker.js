/* Cloudflare Worker entry for jellykit-clone.
 * Serves the static site from Workers Static Assets (env.ASSETS) and adds
 * security headers + long cache times for immutable static assets.
 * The site itself is plain static files with relative paths, so it works
 * identically on Workers Static Assets and GitHub Pages.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Serve the requested file from static assets.
    let response = await env.ASSETS.fetch(request);

    // Clean URLs: /tools/foo redirects to /tools/foo.html if the bare path 404s.
    if (response.status === 404 && !url.pathname.endsWith('/') && !url.pathname.includes('.')) {
      const htmlUrl = new URL(url.pathname + '.html', url);
      const htmlResponse = await env.ASSETS.fetch(htmlUrl);
      if (htmlResponse.status === 200) {
        response = htmlResponse;
      }
    }

    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('Permissions-Policy', 'camera=(self), microphone=(self)');
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    // Long cache for versioned/static assets; HTML stays fresh.
    if (/\.(css|js|png|jpg|jpeg|webp|svg|ico|woff2?|json)$/.test(url.pathname)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      headers.set('Cache-Control', 'public, max-age=3600');
    }

    return new Response(response.body, { status: response.status, headers });
  },
};
