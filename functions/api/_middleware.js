// functions/api/_middleware.js
// CORS middleware — runs before every /api/* handler.

export async function onRequest({ request, next }) {
  // Server-to-server only: no CORS headers, no preflight (the handler answers 405).
  if (['/api/matrix-stats', '/api/weekly'].includes(new URL(request.url).pathname.replace(/\/+$/, ''))) return next();

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  const response = await next();
  response.headers.set('Access-Control-Allow-Origin', '*');
  return response;
}
