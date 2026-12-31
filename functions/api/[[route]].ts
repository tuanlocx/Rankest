import { handle } from 'hono/cloudflare-pages';
import { app } from '../../worker/app';

// Catch-all Pages Function: mọi request /api/* đều đi qua Hono app.
export const onRequest = handle(app);
