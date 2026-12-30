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

    if (req.url === '/api/v1/slots' && req.method === 'POST') {
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'slot-1',
          batch_id: body.batch_id,
          vendor_id: 'v1',
          starts_at: body.starts_at,
          ends_at: body.ends_at,
          capacity: body.capacity,
          reserved_count: 0,
          available_capacity: body.capacity,
          is_active: true,
          created_at: new Date().toISOString(),
        })
      );
      return;
    }

    if (req.url === '/api/v1/slots?batch_id=b1' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          {
            _id: 'slot-1',
            batch_id: 'b1',
            vendor_id: 'v1',
            starts_at: '2026-12-31T10:00:00Z',
            ends_at: '2026-12-31T12:00:00Z',
            capacity: 3,
            reserved_count: 0,
            available_capacity: 3,
            is_active: true,
            created_at: '2026-12-30T10:00:00Z',
          },
        ])
      );
      return;
    }

    if (req.url === '/api/v1/bookings' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ _id: 'bk-1', batch_id: 'b1', status: 'CONFIRMED', unit_price_paise: 42000 }]));
      return;
    }

    if (req.url === '/api/v1/bookings' && req.method === 'POST') {
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'bk-1',
          batch_id: body.batch_id,
          society_id: 'soc-1',
          service_name: 'AC Service',
          vendor_id: 'v1',
          quote_id: 'q1',
          unit_count: 2,
          unit_price_paise: 42000,
          reference_unit_price_paise: 71000,
          team_size: 4,
          completion_days: 2,
          warranty_days: 30,
          status: 'CONFIRMED',
          has_active_otp: false,
          otp_attempts_remaining: 0,
          has_rating: false,
          created_at: '2026-12-30T10:00:00Z',
          updated_at: '2026-12-30T10:00:00Z',
        })
      );
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ _id: 'bk-1', batch_id: 'b1', status: 'SCHEDULED' }));
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/schedule' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ _id: 'bk-1', batch_id: 'b1', slot_id: body.slot_id, status: 'SCHEDULED' }));
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/start' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ _id: 'bk-1', batch_id: 'b1', status: 'IN_PROGRESS' }));
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/completion-otp' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          booking_id: 'bk-1',
          otp: '654321',
          expires_at: '2026-12-30T10:10:00Z',
          attempts_remaining: 5,
          regenerated: false,
        })
      );
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/complete' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'bk-1',
          batch_id: 'b1',
          status: 'COMPLETED',
          savings_available: true,
          savings_paise: 58000,
        })
      );
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/savings' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          booking_id: 'bk-1',
          status: 'COMPLETED',
          unit_count: 2,
          unit_price_paise: 42000,
          reference_unit_price_paise: 71000,
          savings_available: true,
          savings_paise: 58000,
        })
      );
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/rating' && req.method === 'POST') {
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          _id: 'rev-1',
          booking_id: 'bk-1',
          batch_id: 'b1',
          society_id: 'soc-1',
          vendor_id: 'v1',
          resident_user_id: 'u1',
          rating: body.rating,
          tags: body.tags || [],
          comment: body.comment || null,
          created_at: '2026-12-30T10:15:00Z',
        })
      );
      return;
    }

    if (req.url === '/api/v1/bookings/bk-1/rating' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ _id: 'rev-1', booking_id: 'bk-1', rating: 5, tags: ['On time'] }));
      return;
    }

    if (req.url === '/api/v1/reviews/vendor/v1?skip=0&limit=10' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ vendor_id: 'v1', average_rating: 5.0, review_count: 1, reviews: [] }));
      return;
    }

    if (req.url === '/api/v1/savings/me' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          scope: 'resident',
          completed_bookings_count: 1,
          counted_bookings_count: 1,
          unavailable_bookings_count: 0,
          savings_available: true,
          total_savings_paise: 58000,
          bookings: [],
        })
      );
      return;
    }

    if (req.url === '/api/v1/savings/society' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          scope: 'society',
          society_id: 'soc-1',
          completed_bookings_count: 1,
          counted_bookings_count: 1,
          unavailable_bookings_count: 0,
          savings_available: true,
          total_savings_paise: 58000,
          bookings: [],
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
    const { authApi, batchesApi, bookingsApi, quotesApi, reviewsApi, savingsApi, slotsApi, usersApi } =
      await import(pathToFileURL(path.join(mobileRoot, 'services/api/endpoints.ts')).href);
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

    // 2b. Slots, bookings, OTP, completion, ratings, and savings endpoints
    const createdSlot = await slotsApi.create({
      batch_id: 'b1',
      starts_at: '2026-12-31T10:00:00Z',
      ends_at: '2026-12-31T12:00:00Z',
      capacity: 3,
    });
    assert.equal(createdSlot._id, 'slot-1');
    const slotList = await slotsApi.listByBatch('b1');
    assert.equal(slotList[0].available_capacity, 3);

    const confirmed = await bookingsApi.confirm({ batch_id: 'b1' });
    assert.equal(confirmed._id, 'bk-1');
    assert.equal(confirmed.reference_unit_price_paise, 71000);
    const listedBookings = await bookingsApi.list();
    assert.equal(listedBookings.length, 1);
    const fetchedBooking = await bookingsApi.getById('bk-1');
    assert.equal(fetchedBooking.status, 'SCHEDULED');
    const scheduled = await bookingsApi.schedule('bk-1', { slot_id: 'slot-1' });
    assert.equal(scheduled.slot_id, 'slot-1');
    const started = await bookingsApi.start('bk-1');
    assert.equal(started.status, 'IN_PROGRESS');
    const otpResp = await bookingsApi.generateCompletionOtp('bk-1');
    assert.equal(otpResp.otp, '654321');
    const completed = await bookingsApi.completeWithOtp('bk-1', { otp: '654321' });
    assert.equal(completed.status, 'COMPLETED');
    assert.equal(completed.savings_paise, 58000);
    const bookingSavings = await bookingsApi.getSavings('bk-1');
    assert.equal(bookingSavings.savings_available, true);
    const ratingCreated = await bookingsApi.submitRating('bk-1', {
      rating: 5,
      tags: ['On time'],
      comment: 'Great',
    });
    assert.equal(ratingCreated.rating, 5);
    const ratingFetched = await bookingsApi.getRating('bk-1');
    assert.equal(ratingFetched.rating, 5);
    const vendorReviews = await reviewsApi.listByVendor('v1', { skip: 0, limit: 10 });
    assert.equal(vendorReviews.average_rating, 5.0);
    const mySav = await savingsApi.getMine();
    assert.equal(mySav.total_savings_paise, 58000);
    const socSav = await savingsApi.getSociety();
    assert.equal(socSav.society_id, 'soc-1');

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
