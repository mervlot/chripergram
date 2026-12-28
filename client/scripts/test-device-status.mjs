// Run: node --experimental-strip-types scripts/test-device-status.mjs
// Tests for independent microphone/camera detection and status colours.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

const memory = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  },
});

const { useDevices } = await import('../src/store/devices.ts');

const audioDevice = { kind: 'audioinput', deviceId: 'mic-1', label: 'Built-in Mic', groupId: 'a' };
const videoDevice = { kind: 'videoinput', deviceId: 'cam-1', label: 'Built-in Camera', groupId: 'v' };

function makeStream(audio = false, video = false) {
  const tracks = [];
  if (audio) tracks.push({ kind: 'audio', stop() {} });
  if (video) tracks.push({ kind: 'video', stop() {} });
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
    getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
  };
}

function setup({
  permission = { microphone: 'granted', camera: 'granted' },
  devices = [audioDevice, videoDevice],
  getUserMedia = async () => makeStream(true, true),
} = {}) {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { isSecureContext: true, murmurDesktop: undefined },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      permissions: {
        query: async ({ name }) => ({ state: permission[name] ?? 'prompt' }),
      },
      mediaDevices: {
        enumerateDevices: async () => devices,
        getUserMedia,
      },
    },
  });
}

function resetStore() {
  useDevices.setState({
    mics: [],
    cams: [],
    micId: null,
    camId: null,
    mic: { status: 'idle', detail: null, settingsKind: null },
    cam: { status: 'idle', detail: null, settingsKind: null },
  });
}

try {
  // 1. Scan lists devices but leaves unverified kinds yellow/idle.
  resetStore();
  setup();
  await useDevices.getState().scan();
  assert.deepEqual(useDevices.getState().mics.map((d) => d.deviceId), ['mic-1']);
  assert.deepEqual(useDevices.getState().cams.map((d) => d.deviceId), ['cam-1']);
  assert.equal(useDevices.getState().mic.status, 'idle');
  assert.equal(useDevices.getState().cam.status, 'idle');

  // 2. Detect probes microphone and camera independently: a working mic turns
  // green/active even when camera capture is denied.
  resetStore();
  const calls = [];
  setup({
    permission: { microphone: 'granted', camera: 'prompt' },
    getUserMedia: async (constraints) => {
      calls.push(constraints);
      if (constraints.video) {
        throw new DOMException('Permission denied', 'NotAllowedError');
      }
      return makeStream(true);
    },
  });
  await useDevices.getState().refresh();
  assert.equal(calls.length, 2, 'detect should probe both microphone and camera');
  assert.deepEqual(calls[0], { audio: true });
  assert.deepEqual(calls[1], { video: true });
  assert.equal(useDevices.getState().mic.status, 'active');
  assert.equal(useDevices.getState().cam.status, 'blocked');
  assert.match(useDevices.getState().cam.detail || '', /browser settings/i);

  // 3. Granted camera permission with no camera hardware becomes red/missing
  // immediately, without invoking getUserMedia for video.
  resetStore();
  const missingCalls = [];
  setup({
    permission: { microphone: 'granted', camera: 'granted' },
    devices: [audioDevice],
    getUserMedia: async (constraints) => {
      missingCalls.push(constraints);
      return makeStream(Boolean(constraints.audio), Boolean(constraints.video));
    },
  });
  await useDevices.getState().refresh();
  assert.deepEqual(missingCalls, [{ audio: true }], 'should not call getUserMedia for a missing camera');
  assert.equal(useDevices.getState().mic.status, 'active');
  assert.equal(useDevices.getState().cam.status, 'missing');
  assert.match(useDevices.getState().cam.detail || '', /no camera/i);

  // 4. Permission blocked by the browser is red/blocked on scan without probing.
  resetStore();
  let probeCalls = 0;
  setup({
    permission: { microphone: 'denied', camera: 'granted' },
    devices: [videoDevice],
    getUserMedia: async () => {
      probeCalls += 1;
      return makeStream(true, true);
    },
  });
  await useDevices.getState().scan();
  assert.equal(useDevices.getState().mic.status, 'blocked');
  assert.equal(useDevices.getState().cam.status, 'idle');
  assert.match(useDevices.getState().mic.detail || '', /browser settings/i);
  await useDevices.getState().probe('microphone');
  assert.equal(probeCalls, 0, 'denied microphone should not call getUserMedia');
  assert.equal(useDevices.getState().mic.status, 'blocked');

  // 5. Successful microphone probe makes label available after permission and
  // updates the store to active/green.
  resetStore();
  setup({
    permission: { microphone: 'prompt', camera: 'prompt' },
    devices: [],
    getUserMedia: async (constraints) => {
      // Simulate the browser revealing devices only after permission is granted.
      setup({
        permission: { microphone: 'granted', camera: 'granted' },
        devices: constraints.audio ? [audioDevice] : [],
        getUserMedia: async () => makeStream(true, false),
      });
      return makeStream(true, false);
    },
  });
  await useDevices.getState().probe('microphone');
  assert.equal(useDevices.getState().mic.status, 'active');
  assert.deepEqual(useDevices.getState().mics.map((d) => d.label), ['Built-in Mic']);

  console.log('device status tests passed');
} finally {
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
  else delete globalThis.navigator;
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else delete globalThis.window;
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  else delete globalThis.localStorage;
}
