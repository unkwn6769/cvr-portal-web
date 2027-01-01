import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

// Load local .env automatically if present (Node 22+ built-in, no extra package required)
const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const config = loadConfig();
const app = createApp(config);

serve(
  {
    fetch: app.fetch,
    hostname: '0.0.0.0',
    port: config.port,
  },
  (info) => {
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        event: 'server_started',
        hostname: info.address,
        port: info.port,
        env: config.nodeEnv,
        liveConfigured: Boolean(config.cvrAppKey),
      })
    );
  }
);
