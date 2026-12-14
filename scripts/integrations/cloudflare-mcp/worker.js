import { onRequest } from '../../../functions/mcp.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/mcp') return onRequest({ request, env, ctx });
    return env.ASSETS.fetch(request);
  },
};
