// Run: node --experimental-strip-types scripts/test-media-access.mjs
// Tests for browser/desktop media-permission error classification.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The app imports sibling modules without extensions (handled by Vite/tsc);
// map those specifiers to .ts files so this standalone Node test can load it.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  requestUserMedia,
  ensureCallPermissions,
  queryMediaPermission,
  blockedMediaMessage,
} = await import('../src/lib/mediaAccess.ts');

const fakeStream = { id: 'fake-stream', getTracks: () => [] };
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

function setup({ secure = true, mediaDevices, desktop, permissions } = {}) {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { isSecureContext: secure, murmurDesktop: desktop },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaDevices, permissions },
  });
}

function permissionQuery(states) {
  return {
    query: async ({ name }) => {
      const state = states[name];
      if (state instanceof Error) throw state;
      return { state };
    },
  };
}

async function expectFailure(constraints, options) {
  try {
    await requestUserMedia(constraints, options);
  } catch (error) {
    return error;
  }
  throw new Error('expected requestUserMedia to reject');
}

try {
  // 1. Insecure origins (plain HTTP on a LAN IP, the common phone case) have
  // no mediaDevices at all. The error must explain that HTTPS is required.
  setup({ secure: false, mediaDevices: undefined, desktop: undefined });
  {
    const err = await expectFailure({ audio: true });
    assert.match(err.message, /https/i, 'insecure context error should mention HTTPS');
    assert.equal(err.settingsKind, null, 'no system-settings action on the web');
  }

  // 2. Browser-denied permission on the web (no desktop bridge) should point
  // at browser site settings, not desktop system settings.
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: {
      getUserMedia: async () => {
        throw new DOMException('Permission denied', 'NotAllowedError');
      },
    },
  });
  {
    const err = await expectFailure({ audio: true });
    assert.match(err.message, /browser/i, 'web denial should mention browser settings');
    assert.equal(err.settingsKind, null, 'web should not offer desktop system settings');
  }

  // 3. Desktop with a system block and an openMediaSettings bridge keeps the
  // actionable system-settings path.
  setup({
    secure: true,
    desktop: {
      isDesktop: true,
      platform: 'linux',
      requestMediaAccess: async () => ({ microphone: 'not-determined', camera: 'granted' }),
      openMediaSettings: () => {},
    },
    mediaDevices: {
      getUserMedia: async () => {
        throw new DOMException('Permission denied', 'NotAllowedError');
      },
    },
  });
  {
    const err = await expectFailure({ audio: true });
    assert.match(err.message, /system settings/i);
    assert.equal(err.settingsKind, 'microphone');
  }

  // 4. A video request with no camera attached should say so specifically.
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: {
      getUserMedia: async () => {
        throw new DOMException('Requested device not found', 'NotFoundError');
      },
      enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'mic' }],
    },
  });
  {
    const err = await expectFailure({ audio: true, video: true });
    assert.match(err.message, /no camera/i);
  }

  // 5. Audio-only NotFound keeps the microphone wording.
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: {
      getUserMedia: async () => {
        throw new DOMException('Requested device not found', 'NotFoundError');
      },
      enumerateDevices: async () => [],
    },
  });
  {
    const err = await expectFailure({ audio: true });
    assert.match(err.message, /no microphone/i);
    assert.equal(err.reason, 'missing-device');
  }

  // 6. A combined audio+video denial mentions both and offers no desktop button.
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: {
      getUserMedia: async () => {
        throw new DOMException('Permission denied', 'NotAllowedError');
      },
    },
  });
  {
    const err = await expectFailure({ audio: true, video: true });
    assert.match(err.message, /microphone and camera/i);
    assert.equal(err.settingsKind, null);
  }

  // 7. Secure context but getUserMedia missing (older/in-app browser).
  setup({ secure: true, desktop: undefined, mediaDevices: {} });
  {
    const err = await expectFailure({ audio: true });
    assert.match(err.message, /does not support/i);
  }

  // 8. An interrupted prompt gets a retry-able message.
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: {
      getUserMedia: async () => {
        throw new DOMException('Aborted', 'AbortError');
      },
    },
  });
  {
    const err = await expectFailure({ audio: true });
    assert.match(err.message, /interrupted|try again/i);
  }

  // 9. Successful capture passes the stream through untouched.
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: { getUserMedia: async () => fakeStream },
  });
  {
    const stream = await requestUserMedia({ audio: true });
    assert.equal(stream, fakeStream);
  }

  // 10. Permissions already denied in site settings: fail immediately with a
  // browser-settings message before even calling getUserMedia.
  let deniedGetUserMediaCalls = 0;
  setup({
    secure: true,
    desktop: undefined,
    permissions: permissionQuery({ microphone: 'denied', camera: 'granted' }),
    mediaDevices: {
      getUserMedia: async () => {
        deniedGetUserMediaCalls += 1;
        return fakeStream;
      },
    },
  });
  {
    const err = await expectFailure({ audio: true });
    assert.equal(err.reason, 'browser-blocked');
    assert.match(err.message, /browser settings/i);
    assert.equal(err.settingsKind, null);
    assert.equal(deniedGetUserMediaCalls, 0, 'should not call getUserMedia when permission query denies');
    await assert.rejects(
      ensureCallPermissions('audio'),
      (error) => error.reason === 'browser-blocked' && /microphone/i.test(error.message),
    );
  }

  // 11. A browser that reports permission granted but never answers
  // getUserMedia should time out instead of hanging forever, and release a
  // stream that arrives after the timeout.
  let lateTrackStopped = false;
  const lateStream = {
    getTracks: () => [{ stop: () => { lateTrackStopped = true; } }],
    getAudioTracks: () => [{ stop: () => { lateTrackStopped = true; } }],
  };
  setup({
    secure: true,
    desktop: undefined,
    permissions: permissionQuery({ microphone: 'granted', camera: 'granted' }),
    mediaDevices: {
      getUserMedia: () => new Promise((resolve) => setTimeout(() => resolve(lateStream), 80)),
    },
  });
  {
    const t0 = Date.now();
    const err = await expectFailure({ audio: true }, { timeoutMs: 25 });
    assert.equal(err.reason, 'timeout');
    assert.match(err.message, /took too long|didn't respond|did not respond/i);
    assert.ok(Date.now() - t0 < 75, 'should reject at the timeout, not wait for the browser');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(lateTrackStopped, true, 'late stream must be stopped after an aborted request');
  }

  // 12. Video calls preflight the camera too: a denied camera is caught before
  // any capture starts, and a granted-but-missing camera reports no camera.
  setup({
    secure: true,
    desktop: undefined,
    permissions: permissionQuery({ microphone: 'granted', camera: 'denied' }),
    mediaDevices: { getUserMedia: async () => fakeStream },
  });
  {
    await assert.rejects(
      ensureCallPermissions('video'),
      (error) => error.reason === 'browser-blocked' && /camera/i.test(error.message),
    );
  }
  setup({
    secure: true,
    desktop: undefined,
    permissions: permissionQuery({ microphone: 'granted', camera: 'granted' }),
    mediaDevices: {
      enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'mic' }],
      getUserMedia: async () => fakeStream,
    },
  });
  {
    await assert.rejects(
      ensureCallPermissions('video'),
      (error) => error.reason === 'missing-device' && /no camera/i.test(error.message),
    );
  }
  {
    // Audio calls only need the microphone.
    await ensureCallPermissions('audio');
  }

  // 13. queryMediaPermission degrades gracefully where the Permissions API is
  // missing or rejects microphone/camera (some Safari versions).
  setup({ secure: true, desktop: undefined, mediaDevices: {}, permissions: undefined });
  assert.equal(await queryMediaPermission('microphone'), 'unknown');
  setup({
    secure: true,
    desktop: undefined,
    mediaDevices: {},
    permissions: permissionQuery({ microphone: new TypeError('unsupported'), camera: 'prompt' }),
  });
  assert.equal(await queryMediaPermission('microphone'), 'unknown');
  assert.equal(await queryMediaPermission('camera'), 'prompt');

  // 14. Shared blocked-message wording for the settings cards.
  assert.match(blockedMediaMessage('microphone'), /browser settings/i);
  assert.match(blockedMediaMessage('camera'), /camera access/i);

  console.log('media access permission tests passed');
} finally {
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
  else delete globalThis.navigator;
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else delete globalThis.window;
}
