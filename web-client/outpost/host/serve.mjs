// Standalone catalog with an optional community database. Never load the game gateway or its data.
import { createServer } from 'node:http';
import { readPlayer } from './player.mjs';
import { readPreviews } from './preview.mjs';
import { openCommunity } from './community.mjs';
import { resolve } from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import { stable } from '../../public/outpost/model.mjs';
import { checkUpdates } from '../../public/outpost/updates.mjs';
import { serveSite } from '../site.mjs';
import { fingerprint, parseHostOptions, readCatalog, readEnvelope, readPublicKey } from './sign.mjs';

const HOST = '127.0.0.1';
const usage = `node outpost/host/serve.mjs [--port 8790] [--catalog SIGNED.json --public-key PUBLIC.pem]
  [--community DATABASE --origin ORIGIN [--player-files DIRECTORY]] [--local-previews DIRECTORY]
Use --local-previews only on this computer. Never forward this port or expose it through a proxy.`;

async function snapshot(opts) {
  if (Boolean(opts.catalog) !== Boolean(opts['public-key'])) throw new Error(usage);
  const key = opts.catalog ? readPublicKey(opts['public-key']) : null;
  const envelope = key ? readEnvelope(opts.catalog, key) : null;
  const catalog = envelope ? envelope.catalog : readCatalog();
  if (opts['player-files'] && !opts.community)
    throw new Error('Enable community hosting to serve a reviewed player package.');
  const player = opts['player-files'] ? await readPlayer(opts['player-files'], catalog) : null;
  const previews = opts['local-previews'] ? readPreviews(opts['local-previews'], catalog) : null;
  const state = {
    ...(player && { player: player.info }),
    ...(previews && { localPreviews: previews.info }),
    mode: 'catalog', community: !!opts.community, catalog, profiles: [], selected: '', localIds: [], localCollectionIds: [],
    saved: [], following: [], seen: { projects: [], collections: [] }, clientVersion: pkg.version,
    feed: {
      configured: Boolean(key), status: key ? 'current' : 'bundled',
      checkedAt: key ? new Date().toISOString() : null
    },
    boot: {
      active: null, pending: null, previous: null, mode: 'none', available: false,
      reason: 'Open JAFFM Outpost in the local Web Client to apply a profile.'
    }
  };
  state.updates = checkUpdates(state);
  // A running host never rereads a changed catalog or starts serving a half-published release.
  return Object.freeze({
    previews,
    community: opts.community ? openCommunity({ catalog, path: opts.community, origin: opts.origin, player }) : null,
    sequence: catalog.sequence,
    fingerprint: key ? fingerprint(key) : null,
    state: JSON.stringify(state),
    feed: envelope ? stable(envelope) : null
  });
}

function reply(req, res, code, body, type = 'text/plain') {
  res.writeHead(code, {
    'Content-Type': `${type}; charset=utf-8`,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

async function handle(req, res, data) {
  if (data.previews && !data.previews.permits(req)) return reply(req, res, 403, 'Local browser only.');
  if (data.community && req.url.startsWith('/outpost/community/') && await data.community.handle(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return reply(req, res, 405, 'Read-only catalog.');
  }
  const path = req.url.split('?', 1)[0];
  if (data.previews?.handle(req, res, data.state, reply)) return;
  if (path === '/outpost/api/state') return reply(req, res, 200, data.state, 'application/json');
  if (path === '/outpost/v1/catalog.json' && data.feed)
    return reply(req, res, 200, data.feed, 'application/json');
  if (path.startsWith('/outpost/api/') || path.startsWith('/outpost/v1/'))
    return reply(req, res, 404, 'Not found.');
  if (path === '/dds.js' || path === '/outpost' || path.startsWith('/outpost/')) {
    if (await serveSite(req, res)) return;
  }
  reply(req, res, 404, 'Not found.');
}

async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) return console.log(usage);
  const opts = parseHostOptions(args, ['port', 'catalog', 'public-key', 'community', 'origin', 'player-files', 'local-previews']);
  const port = opts.port ?? '8790';
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535)
    throw new Error('Use a port from 1 to 65535.');
  if (Boolean(opts.community) !== Boolean(opts.origin)) throw new Error(usage);
  if (opts['local-previews'] && opts.origin && opts.origin !== `http://${HOST}:${port}`)
    throw new Error('Local preview media requires the direct loopback origin. Disable all forwarding.');
  if (opts.origin?.startsWith('http:') && opts.origin !== `http://${HOST}:${port}`)
    throw new Error('The loopback community origin must match the host and port.');
  const data = await snapshot(opts);
  const server = createServer({ headersTimeout: 10000, requestTimeout: 15000 }, (req, res) => {
    handle(req, res, data).catch(() => {
      if (res.headersSent) res.destroy();
      else reply(req, res, 500, 'Catalog request failed.');
    });
  });
  server.once('close', () => data.community?.close());
  server.on('error', error => {
    console.error(`JAFFM Outpost could not listen on ${HOST}:${port} (${error.code}).`);
    process.exitCode = 1;
  });
  server.listen(Number(port), HOST, () => {
    console.log(`JAFFM Outpost catalog sequence ${data.sequence} at http://${HOST}:${port}/outpost/`);
    if (data.community) console.log('Community enabled at', opts.origin);
    if (data.previews) console.log('Private preview media enabled. Do not publish, proxy or forward this port.');
    console.log(data.fingerprint ? `Public key SHA-256 (SPKI DER) ${data.fingerprint}` :
      'Bundled catalog only. The signed update endpoint is disabled.');
  });
}

if (import.meta.main ?? (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)) {
  try { await main(process.argv.slice(2)); }
  catch (error) {
    console.error(`JAFFM Outpost host failed to start. ${error.message}`);
    process.exitCode = 1;
  }
}
