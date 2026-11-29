// Conversation log: every voice turn and call update, one JSON line each.
// Printed to the console (docker logs) and saved to data/logs/YYYY-MM-DD.jsonl so a run
// can be reviewed afterwards. Phone numbers are masked.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

function mask(value) {
  return typeof value === 'string' ? value.replace(/\+?\d[\d\s-]{7,}\d/g, (m) => `…${m.replace(/\D/g, '').slice(-4)}`) : value;
}

export function logEvent(type, data = {}) {
  const entry = { at: new Date().toISOString(), type, ...JSON.parse(JSON.stringify(data, (k, v) => mask(v))) };
  const line = JSON.stringify(entry);
  console.log(`[${type}] ${line}`);
  try {
    const dir = path.join(config.dataDir, 'logs');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, `${entry.at.slice(0, 10)}.jsonl`), `${line}\n`);
  } catch {
    /* logging must never break the app */
  }
}
