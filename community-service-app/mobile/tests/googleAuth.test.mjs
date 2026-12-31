import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') {
      return { shortCircuit: true, url: 'virtual:react-native-auth-test' };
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
    if (url === 'virtual:react-native-auth-test') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `export const Platform = { OS: 'web' };`,
      };
    }
    return nextLoad(url, context);
  },
});

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

test('Google web OAuth state preserves vendor selectedRole across redirect and rejects state mismatch', async () => {
  const {
    extractGoogleAuthParamsFromUrl,
    savePendingGoogleRole,
    consumePendingGoogleRole,
  } = await import(pathToFileURL(path.join(mobileRoot, 'services/auth/webOAuthState.ts')).href);

  const storage = createMemoryStorage();
  savePendingGoogleRole(storage, 'state-vendor-123', 'vendor');

  const params = extractGoogleAuthParamsFromUrl(
    'http://localhost:8081/login#state=state-vendor-123&id_token=fake-jwt-token&token_type=Bearer'
  );
  assert.equal(params.idToken, 'fake-jwt-token');
  assert.equal(params.state, 'state-vendor-123');

  const consumed = consumePendingGoogleRole(storage, params.state, 'resident');
  assert.deepEqual(consumed, { role: 'vendor', stateValid: true });

  // Pending entry is single-use
  const emptyAgain = consumePendingGoogleRole(storage, params.state, 'resident');
  assert.deepEqual(emptyAgain, { role: 'resident', stateValid: true });

  // State mismatch must be rejected
  savePendingGoogleRole(storage, 'expected-state', 'vendor');
  const mismatched = consumePendingGoogleRole(storage, 'tampered-state', 'resident');
  assert.deepEqual(mismatched, { role: 'resident', stateValid: false });
});

test('isConfiguredGoogleClientId rejects placeholders and accepts real client IDs', async () => {
  const { isConfiguredGoogleClientId } = await import(
    pathToFileURL(path.join(mobileRoot, 'services/config.ts')).href
  );

  assert.equal(isConfiguredGoogleClientId(''), false);
  assert.equal(isConfiguredGoogleClientId('your_google_web_client_id'), false);
  assert.equal(isConfiguredGoogleClientId('mock_web_client_id'), false);
  assert.equal(isConfiguredGoogleClientId('1234567890-abc.apps.googleusercontent.com'), true);
});
