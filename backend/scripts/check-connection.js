#!/usr/bin/env node
/**
 * Connection checker for Charon Bank.
 *
 * Usage (from any device with Node.js 18+):
 *   node check-connection.js [bank-url] [api-key]
 *
 * Examples:
 *   node check-connection.js http://192.168.1.10:4440
 *   node check-connection.js http://192.168.1.10:4440 my-secret
 *
 * Environment variables (used when arguments are omitted):
 *   CHARON_BANK_URL, API_SECRET
 *
 * `/health` is public (no API key needed). If an API key is available, the
 * script also verifies an authenticated endpoint.
 */
const path = require('path');

try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch {
  // dotenv is optional for this standalone script.
}

const bankUrl = (process.argv[2] || process.env.CHARON_BANK_URL || 'http://localhost:4440')
  .trim()
  .replace(/\/+$/, '');
const apiKey = process.argv[3] || process.env.API_SECRET || '';
const TIMEOUT_MS = 5000;

async function probe(label, url, headers = {}) {
  const start = Date.now();
  let res;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    console.error(`  FAIL  ${label}: cannot reach ${url}`);
    console.error(`        ${err.message}`);
    console.error('        Check the Bank is running, the IP/port are correct, and firewall allows TCP 4440.');
    return null;
  }
  const elapsed = Date.now() - start;
  let body;
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  return { status: res.status, body, elapsed };
}

async function main() {
  console.log(`\n== Charon Bank Connection Check ==\n`);
  console.log(`Target: ${bankUrl}\n`);

  const health = await probe('GET /health', `${bankUrl}/health`);
  if (!health) process.exit(1);

  if (health.status !== 200 || health.body.ok !== true) {
    console.error(`  FAIL  GET /health returned HTTP ${health.status}`);
    console.error(`        Response: ${JSON.stringify(health.body)}`);
    console.error('        Make sure you are pointing at Charon Bank (not another service on this port).');
    process.exit(1);
  }
  console.log(`  PASS  GET /health (${health.elapsed} ms) — service: ${health.body.service}`);

  if (apiKey) {
    const auth = await probe('GET /api/leaderboard', `${bankUrl}/api/leaderboard`, { 'X-API-Key': apiKey });
    if (!auth || auth.status !== 200 || auth.body.ok !== true) {
      if (auth) console.error(`        Response: ${JSON.stringify(auth.body)}`);
      process.exit(1);
    }
    console.log(`  PASS  GET /api/leaderboard with X-API-Key (${auth.elapsed} ms)`);
  } else {
    console.log('  SKIP  Authenticated endpoint (no API key provided)');
  }

  console.log(`\nStreamer.bot Global Variable: CharonBankUrl = ${bankUrl}`);
  console.log('== Connection OK ==\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
