import { handle } from '../../src/server/handler.js';
export default (request: Request) => handle(request, process.env);
// The limit keeps the site from being used as a free proxy.
export const config = { path: '/api/*', rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 30 } };
