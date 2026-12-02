// HTTP layer: static files for the web app, a small JSON API and demo sign-in.
// No framework; node:http only.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createService, HttpError } from './service.js';
import { TRADES, PROPERTY_TYPES, SIZE_BANDS, URGENCY } from '../shared/trades.js';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const STATIC = { '/shared/': path.join(ROOT, 'shared'), '/': path.join(ROOT, 'web') };
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const MAX_BODY = 64 * 1024;
const COOKIE = 'hm_session';

export function createApp({ store, clock = () => new Date() }) {
  const service = createService(store, clock);
  const sessions = new Map(); // token -> userId (demo sign-in, kept in memory)

  function currentUser(req) {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    const userId = token && sessions.get(token);
    return userId ? store.get('users', userId) : null;
  }

  const routes = [
    ['GET', /^\/api\/meta$/, () => ({ trades: TRADES, propertyTypes: PROPERTY_TYPES, sizeBands: SIZE_BANDS, urgency: URGENCY })],
    ['GET', /^\/api\/localities\/(loc_[0-9]+)$/, ({ match }) => service.localityById(match[1])],
    ['GET', /^\/api\/localities$/, ({ url }) => service.searchLocalities(url.searchParams.get('q') ?? '', 10)],
    [
      'GET',
      /^\/api\/pros$/,
      ({ url }) =>
        service.search({
          trade: url.searchParams.get('trade') || null,
          localityId: url.searchParams.get('locality'),
          radiusKm: Number(url.searchParams.get('radius') ?? 25),
          page: Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1),
        }),
    ],
    ['GET', /^\/api\/pros\/([a-z0-9-]+)$/, ({ match }) => service.proBySlug(match[1])],
    ['POST', /^\/api\/job-requests$/, ({ body, user }) => service.createJobRequest(body, user), 201],
    ['GET', /^\/api\/demo-accounts$/, () => demoAccounts(store)],
    ['GET', /^\/api\/session$/, ({ user }) => ({ user: user && { id: user.id, name: user.name, role: user.role } })],
    [
      'POST',
      /^\/api\/session$/,
      ({ body, res }) => {
        const user = store.get('users', String(body?.userId ?? ''));
        if (!user) throw new HttpError(404, 'Unknown account.');
        const token = randomBytes(24).toString('base64url');
        sessions.set(token, user.id);
        res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict`);
        return { user: { id: user.id, name: user.name, role: user.role } };
      },
    ],
    [
      'DELETE',
      /^\/api\/session$/,
      ({ req, res }) => {
        sessions.delete(parseCookies(req.headers.cookie)[COOKIE]);
        res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
        return { user: null };
      },
    ],
    ['GET', /^\/api\/me\/leads$/, ({ user }) => service.leadsFor(user)],
    ['POST', /^\/api\/me\/leads\/([a-z0-9_]+)$/, ({ user, match, body }) => service.respondToLead(user, match[1], body?.action)],
    ['GET', /^\/api\/me\/requests$/, ({ user }) => service.requestsFor(user)],
    ['GET', /^\/api\/me\/profile$/, ({ user }) => service.myProfile(user)],
    ['PATCH', /^\/api\/me\/profile$/, ({ user, body }) => service.updateProfile(user, body)],
    ['GET', /^\/api\/me\/billing$/, ({ user }) => service.billing(user)],
    ['POST', /^\/api\/me\/billing$/, ({ user, body }) => service.billingAction(user, body?.action)],
  ];

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        for (const [method, pattern, fn, status = 200] of routes) {
          const match = url.pathname.match(pattern);
          if (!match) continue;
          if (req.method !== method) continue;
          const body = method === 'GET' || method === 'DELETE' ? null : await readJson(req);
          const result = await fn({ req, res, url, match, body, user: currentUser(req) });
          return sendJson(res, status, result);
        }
        throw new HttpError(404, 'Not found.');
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
      return await serveStatic(url.pathname, res);
    } catch (err) {
      if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message, details: err.details });
      console.error(err);
      return sendJson(res, 500, { error: 'Something went wrong.' });
    }
  }

  return { handle, server: () => http.createServer(handle), service };
}

function demoAccounts(store) {
  const clients = store.find('users', (u) => u.role === 'client').map((u) => ({ id: u.id, name: u.name, role: 'client' }));
  const pros = store
    .all('pros')
    .slice(0, 30)
    .map((p) => ({ id: p.userId, name: p.displayName, role: 'pro', trades: p.trades }));
  return { clients, pros };
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

async function readJson(req) {
  const type = req.headers['content-type'] ?? '';
  if (!type.startsWith('application/json')) throw new HttpError(415, 'Send JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request too large.');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid JSON.');
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data ?? null);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(body);
}

async function serveStatic(pathname, res) {
  const prefix = pathname.startsWith('/shared/') ? '/shared/' : '/';
  const base = STATIC[prefix];
  let rel = decodeURIComponent(pathname.slice(prefix.length));
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(base, rel);
  // Never serve anything outside the two public folders.
  if (file !== base && !file.startsWith(base + path.sep)) throw new HttpError(404, 'Not found.');
  let data;
  try {
    data = await fs.readFile(file);
  } catch {
    throw new HttpError(404, 'Not found.');
  }
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(data);
}
