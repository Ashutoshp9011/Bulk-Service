import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');

const secureStoreMem = new Map();

// Shim react-native and expo-secure-store for Node-based API client testing
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') {
      return { shortCircuit: true, url: 'virtual:react-native' };
    }
    if (specifier === 'expo-secure-store') {
      return { shortCircuit: true, url: 'virtual:expo-secure-store' };
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:') &&
      !specifier.endsWith('.ts') &&
      !specifier.endsWith('.js') &&
      !specifier.endsWith('.mjs')
    ) {
      const parentPath = fileURLToPath(context.parentURL);
      const tsCandidate = path.resolve(path.dirname(parentPath), `${specifier}.ts`);
      return { shortCircuit: true, url: pathToFileURL(tsCandidate).href };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'virtual:react-native') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `export const Platform = { OS: 'ios' };`,
      };
    }
    if (url === 'virtual:expo-secure-store') {
      globalThis.__TEST_SECURE_STORE__ = secureStoreMem;
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          export async function getItemAsync(k) { return globalThis.__TEST_SECURE_STORE__.get(k) ?? null; }
          export async function setItemAsync(k, v) { globalThis.__TEST_SECURE_STORE__.set(k, v); }
          export async function deleteItemAsync(k) { globalThis.__TEST_SECURE_STORE__.delete(k); }
        `,
      };
    }
    return nextLoad(url, context);
  },
});

test('API client: auth refresh rotation, concurrency dedup, expiration, timeouts & endpoints', async () => {
  let refreshCallCount = 0;
  let currentAccess = 'access-v1';
  let currentRefresh = 'refresh-v1';
  let failRefresh = false;

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const body = rawBody ? JSON.parse(rawBody) : null;

    if (req.url === '/api/v1/slow') {
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }, 250);
      return;
    }

    if (req.url === '/api/v1/auth/google' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          access_token: currentAccess,
          refresh_token: currentRefresh,
          token_type: 'bearer',
          user: {
            _id: 'u1',
            email: 'res@example.com',
            name: 'Resident',
            role: body?.role || 'resident',
            role_selected: Boolean(body?.role),
            is_coordinator: false,
            is_verified: false,
            rating: 0,
            jobs_completed: 0,
            service_categories: [],
            service_pincodes: [],
            status: 'active',
          },
        })
      );
      return;
    }

    if (req.url === '/api/v1/auth/me' && req.method === 'GET') {
      if (req.headers.authorization !== `Bearer ${currentAccess}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: 'Not authenticated' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'u1',
          email: 'res@example.com',
          name: 'Resident',
          role: 'resident',
          role_selected: true,
          is_coordinator: false,
          is_verified: false,
          rating: 0,
          jobs_completed: 0,
          service_categories: [],
          service_pincodes: [],
          status: 'active',
        })
      );
      return;
    }

    if (req.url === '/api/v1/users/me/role' && req.method === 'POST') {
      if (req.headers.authorization !== `Bearer ${currentAccess}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: 'Not authenticated' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'u1',
          email: 'res@example.com',
          name: 'Resident',
          role: body.role,
          role_selected: true,
          is_coordinator: false,
          is_verified: false,
          rating: 0,
          jobs_completed: 0,
          service_categories: [],
          service_pincodes: [],
          status: 'active',
        })
      );
      return;
    }

    if (req.url === '/api/v1/auth/logout' && req.method === 'POST') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url === '/api/v1/auth/logout-all' && req.method === 'POST') {
      if (req.headers.authorization !== `Bearer ${currentAccess}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: 'Not authenticated' }));
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url === '/api/v1/auth/refresh' && req.method === 'POST') {
      refreshCallCount += 1;
      if (failRefresh || body?.refresh_token !== currentRefresh) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: 'Refresh session revoked' }));
        return;
      }
      currentAccess = 'access-v2';
      currentRefresh = 'refresh-v2';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          access_token: currentAccess,
          refresh_token: currentRefresh,
          token_type: 'bearer',
          user: {
            _id: 'u1',
            email: 'res@example.com',
            name: 'Resident',
            role: 'resident',
            is_coordinator: true,
            is_verified: false,
            rating: 0,
            jobs_completed: 0,
            service_categories: [],
            service_pincodes: [],
            status: 'active',
          },
        })
      );
      return;
    }

    if (req.url === '/api/v1/batches' && req.method === 'GET') {
      if (req.headers.authorization !== `Bearer ${currentAccess}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: 'Token expired' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ _id: 'b1', service_name: 'AC Service', status: 'COLLECTING' }]));
      return;
    }

    if (req.url === '/api/v1/quotes' && req.method === 'POST') {
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'q1',
          batch_id: body.batch_id,
          vendor_id: 'v1',
          price_per_unit: body.price_per_unit,
          team_size: body.team_size,
          completion_days: body.completion_days,
          warranty_days: body.warranty_days,
          status: 'PENDING',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ detail: 'Not found' }));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  process.env.EXPO_PUBLIC_API_BASE_URL = `http://127.0.0.1:${addr.port}`;

  try {
    const { apiRequest, configureApiAuth, ApiError } = await import(
      pathToFileURL(path.join(mobileRoot, 'services/api/client.ts')).href
    );
    const { authApi, batchesApi, quotesApi, usersApi } = await import(
      pathToFileURL(path.join(mobileRoot, 'services/api/endpoints.ts')).href
    );
    const { tokenStorage } = await import(
      pathToFileURL(path.join(mobileRoot, 'services/storage/tokens.ts')).href
    );

    let memAccess = 'expired-access-token';
    let memRefresh = 'refresh-v1';
    let sessionExpiredCount = 0;

    await tokenStorage.setTokens(memAccess, memRefresh);
    configureApiAuth({
      getAccessToken: () => memAccess,
      getRefreshToken: () => memRefresh,
      onTokensRefreshed: (session) => {
        memAccess = session.access_token;
        memRefresh = session.refresh_token;
      },
      onSessionExpired: () => {
        memAccess = null;
        memRefresh = null;
        sessionExpiredCount += 1;
      },
    });

    // 0. Google login, /auth/me, role selection, logout
    const loginSession = await authApi.googleLogin('google-id-token');
    assert.equal(loginSession.user.role_selected, false);
    memAccess = loginSession.access_token;
    memRefresh = loginSession.refresh_token;
    const me = await authApi.getMe();
    assert.equal(me.email, 'res@example.com');
    const selected = await usersApi.selectRole('vendor');
    assert.equal(selected.role, 'vendor');
    assert.equal(selected.role_selected, true);
    await authApi.logoutAll();
    await authApi.logout(memRefresh);

    // 1. Concurrent 401 calls deduplicate into one refresh request and both succeed
    memAccess = 'expired-access-token';
    const [b1, b2] = await Promise.all([batchesApi.list(), batchesApi.list()]);
    assert.equal(refreshCallCount, 1);
    assert.equal(memAccess, 'access-v2');
    assert.equal(memRefresh, 'refresh-v2');
    assert.equal(b1[0]._id, 'b1');
    assert.equal(b2[0].service_name, 'AC Service');

    // 2. Vendor quote submission succeeds with rotated token
    const quote = await quotesApi.submit({
      batch_id: 'b1',
      price_per_unit: 420,
      team_size: 4,
      completion_days: 2,
      warranty_days: 30,
    });
    assert.equal(quote._id, 'q1');
    assert.equal(quote.status, 'PENDING');

    // 3. Timeout triggers ApiError(isTimeout=true, isNetworkError=true)
    await assert.rejects(
      () => apiRequest('/api/v1/slow', { timeoutMs: 40, skipAuth: true }),
      (err) => err instanceof ApiError && err.isTimeout && err.isNetworkError
    );

    // 4. Failed refresh clears stored tokens and fires onSessionExpired
    memAccess = 'bad-token';
    failRefresh = true;
    await assert.rejects(
      () => batchesApi.list(),
      (err) => err instanceof ApiError && err.status === 401
    );
    assert.equal(sessionExpiredCount, 1);
    const storedAfter = await tokenStorage.getTokens();
    assert.equal(storedAfter.accessToken, null);
    assert.equal(storedAfter.refreshToken, null);
  } finally {
    server.close();
  }
});
