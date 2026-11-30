export function onRequestGet({ request }) {
  const language = request.cf?.country === 'CN' ? 'zh-CN' : 'en';
  return Response.json({ language }, {
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
