// Entry point: serves the web app and the /api endpoints on one port.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config, keyStatus } from './config.js';
import { api } from './routes.js';

const app = express();
app.disable('x-powered-by');
app.use('/api', api);

// The built web app (web/dist). In Docker it's copied to ./public next to src.
const candidates = [
  process.env.WEB_DIST,
  new URL('../public', import.meta.url).pathname,
  new URL('../../web/dist', import.meta.url).pathname,
].filter(Boolean);
const webDist = candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (webDist) {
  app.use(express.static(webDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.join(webDist, 'index.html')));
} else {
  app.get('/', (req, res) =>
    res.type('html').send('<h1>Call Chey</h1><p>The web app is not built yet. Run <code>npm run build</code> in <code>web/</code>.</p>'),
  );
}

app.listen(config.port, () => {
  const status = keyStatus();
  console.log(`Call Chey running on http://localhost:${config.port}`);
  console.log(`  voice: ${status.voiceReady ? 'ready' : 'key not set (SARVAM_API_KEY)'}`);
  console.log(`  calls: ${status.callsReady ? 'ready' : 'key not set (GOOGLE_MAPS_API_KEY, BOLNA_API_KEY, BOLNA_AGENT_ID)'}`);
  if (status.testMode) console.log(`  TEST MODE: calls go to ${config.testVendorNumbers.length} test numbers`);
});
