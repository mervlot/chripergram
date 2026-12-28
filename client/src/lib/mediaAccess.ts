import { desktopBridge, type MediaAccessKind } from './desktop';

export type MediaErrorReason =
  | 'insecure'
  | 'unsupported'
  | 'system-blocked'
  | 'browser-blocked'
  | 'missing-device'
  | 'busy'
  | 'interrupted'
  | 'timeout'
  | 'unknown';

export type MediaPermissionState = 'granted' | 'denied' | 'prompt' | 'unknown';

export class MediaAccessError extends Error {
  settingsKind: MediaAccessKind | null;
  reason: MediaErrorReason;

  constructor(
    message: string,
    settingsKind: MediaAccessKind | null = null,
    reason: MediaErrorReason = 'unknown',
  ) {
    super(message);
    this.name = 'MediaAccessError';
    this.settingsKind = settingsKind;
    this.reason = reason;
  }
}

// A browser that has silently wedged getUserMedia (or a permission prompt the
// user walked away from) should not leave the UI waiting forever.
export const MEDIA_REQUEST_TIMEOUT_MS = 10_000;
export const MEDIA_PERMISSION_PROMPT_TIMEOUT_MS = 60_000;

function requestedKinds(constraints: MediaStreamConstraints) {
  return {
    audio: Boolean(constraints.audio),
    video: Boolean(constraints.video),
  };
}

function requestedAccessKinds(constraints: MediaStreamConstraints): MediaAccessKind[] {
  const kinds: MediaAccessKind[] = [];
  if (constraints.audio) kinds.push('microphone');
  if (constraints.video) kinds.push('camera');
  return kinds;
}

function blockedKind(
  status: Record<MediaAccessKind, string> | undefined,
  request: { audio: boolean; video: boolean },
): MediaAccessKind | null {
  if (request.audio && ['denied', 'restricted'].includes(status?.microphone ?? '')) return 'microphone';
  if (request.video && ['denied', 'restricted'].includes(status?.camera ?? '')) return 'camera';
  return null;
}

// getUserMedia only exists in a secure context. On phones this is the usual
// failure mode: the dev server is opened over plain HTTP on a LAN IP, where the
// browser hides navigator.mediaDevices entirely.
export function mediaSupportIssue(): string | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'Microphone and camera access is not available here.';
  }
  if (!window.isSecureContext) {
    return 'Voice and video calls need a secure connection. Open Chirpergram over HTTPS (localhost also works).';
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'This browser does not support microphone and camera access. Try a different browser.';
  }
  return null;
}

function supportReason(): MediaErrorReason {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unsupported';
  return !window.isSecureContext ? 'insecure' : 'unsupported';
}

// Only the desktop shell can open OS privacy settings; in a browser the
// "Open settings" button would be a no-op.
export function canOpenMediaSettings(): boolean {
  return Boolean(desktopBridge()?.openMediaSettings);
}

function mediaKindLabel(kind: MediaAccessKind): string {
  return kind === 'camera' ? 'Camera' : 'Microphone';
}

export function blockedMediaMessage(kind: MediaAccessKind): string {
  const label = mediaKindLabel(kind);
  if (canOpenMediaSettings()) {
    return `${label} access is disabled in system settings.`;
  }
  return `${label} access is blocked. Allow ${kind === 'camera' ? 'camera' : 'microphone'} access for this site in your browser settings, then try again.`;
}

function blockedMessageForKinds(kinds: MediaAccessKind[]): string {
  if (kinds.length === 1) return blockedMediaMessage(kinds[0]);
  if (canOpenMediaSettings()) {
    return 'Microphone and camera access are disabled in system settings.';
  }
  return 'Microphone and camera access are blocked. Allow access for this site in your browser settings, then try again.';
}

function mapDesktopState(status: string | undefined): MediaPermissionState {
  if (status === 'granted') return 'granted';
  if (status === 'denied' || status === 'restricted') return 'denied';
  if (status === 'not-determined') return 'prompt';
  return 'unknown';
}

async function queryBrowserPermission(kind: MediaAccessKind): Promise<MediaPermissionState> {
  try {
    const permissions = (
      navigator as Navigator & {
        permissions?: { query: (descriptor: { name: string }) => Promise<{ state?: string }> };
      }
    ).permissions;
    if (!permissions?.query) return 'unknown';
    const result = await permissions.query({ name: kind });
    if (result.state === 'granted' || result.state === 'denied' || result.state === 'prompt') {
      return result.state;
    }
    return 'unknown';
  } catch {
    // Some browsers (older Safari/Firefox) reject microphone/camera queries.
    return 'unknown';
  }
}

async function queryDesktopPermission(kind: MediaAccessKind): Promise<MediaPermissionState> {
  const bridge = desktopBridge();
  if (!bridge?.getMediaAccessStatus) return 'unknown';
  try {
    const status = await bridge.getMediaAccessStatus();
    return mapDesktopState(status?.[kind]);
  } catch {
    return 'unknown';
  }
}

/** Reads the current microphone/camera permission without triggering a prompt. */
export async function queryMediaPermission(kind: MediaAccessKind): Promise<MediaPermissionState> {
  if (typeof navigator === 'undefined') return 'unknown';
  const [browser, desktop] = await Promise.all([
    queryBrowserPermission(kind),
    queryDesktopPermission(kind),
  ]);
  if (browser === 'denied' || desktop === 'denied') return 'denied';
  if (browser !== 'unknown') return browser;
  return desktop;
}

async function enumerateInputs(): Promise<MediaDeviceInfo[] | null> {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return null;
    return await navigator.mediaDevices.enumerateDevices();
  } catch {
    return null;
  }
}

async function hasDevice(kind: 'audioinput' | 'videoinput'): Promise<boolean> {
  const devices = await enumerateInputs();
  // Enumeration unavailable — don't claim a device is missing.
  if (!devices) return true;
  return devices.some((device) => device.kind === kind);
}

function stopStream(stream: MediaStream | null | undefined) {
  try {
    stream?.getTracks?.().forEach((track) => track.stop());
  } catch {
    /* already stopped */
  }
}

async function classifyGetUserMediaError(
  error: unknown,
  request: { audio: boolean; video: boolean },
  systemStatus: Record<MediaAccessKind, string> | undefined,
): Promise<MediaAccessError> {
  if (error instanceof MediaAccessError) return error;
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  const blocked = blockedKind(systemStatus, request);
  if (blocked) {
    return new MediaAccessError(
      `${mediaKindLabel(blocked)} access is disabled in system settings.`,
      blocked,
      'system-blocked',
    );
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    const label =
      request.audio && request.video
        ? 'Microphone and camera access are blocked.'
        : request.video
          ? 'Camera access is blocked.'
          : 'Microphone access is blocked.';
    if (canOpenMediaSettings()) {
      return new MediaAccessError(
        `${label} Allow Chirpergram in system settings and restart the app.`,
        request.video ? 'camera' : 'microphone',
        'system-blocked',
      );
    }
    return new MediaAccessError(
      `${label} Allow access for this site in your browser settings, then try again.`,
      null,
      'browser-blocked',
    );
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    if (request.video && !(await hasDevice('videoinput'))) {
      return new MediaAccessError('No camera was found on this device.', null, 'missing-device');
    }
    if (request.audio && !request.video && !(await hasDevice('audioinput'))) {
      return new MediaAccessError('No microphone was found on this device.', null, 'missing-device');
    }
    return new MediaAccessError(
      request.video && request.audio
        ? 'No working microphone or camera was found.'
        : request.video
          ? 'No camera was found on this device.'
          : 'No microphone was found on this device.',
      null,
      'missing-device',
    );
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return new MediaAccessError(
      request.video
        ? 'The microphone or camera is busy in another app.'
        : 'The microphone is busy in another app.',
      null,
      'busy',
    );
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return new MediaAccessError(
      'The selected call device is no longer available.',
      null,
      'missing-device',
    );
  }
  if (name === 'AbortError') {
    return new MediaAccessError(
      'The microphone or camera request was interrupted. Please try again.',
      null,
      'interrupted',
    );
  }
  return new MediaAccessError('Chirpergram could not start the microphone or camera.', null, 'unknown');
}

export interface RequestMediaOptions {
  timeoutMs?: number;
}

export async function requestUserMedia(
  constraints: MediaStreamConstraints,
  options: RequestMediaOptions = {},
): Promise<MediaStream> {
  const bridge = desktopBridge();
  const request = requestedKinds(constraints);
  const supportIssue = mediaSupportIssue();
  if (supportIssue) throw new MediaAccessError(supportIssue, null, supportReason());

  // If the browser already knows the site is blocked, fail immediately with an
  // actionable message instead of calling getUserMedia (which may hang for a
  // long time before rejecting with the same answer).
  const deniedKinds: MediaAccessKind[] = [];
  let awaitingPrompt = false;
  for (const kind of requestedAccessKinds(constraints)) {
    const state = await queryMediaPermission(kind);
    if (state === 'denied') deniedKinds.push(kind);
    if (state === 'prompt') awaitingPrompt = true;
  }
  if (deniedKinds.length > 0) {
    const single = deniedKinds.length === 1 && canOpenMediaSettings() ? deniedKinds[0] : null;
    throw new MediaAccessError(blockedMessageForKinds(deniedKinds), single, 'browser-blocked');
  }

  let systemStatus: Record<MediaAccessKind, string> | undefined;

  if (bridge?.requestMediaAccess) {
    systemStatus = await bridge.requestMediaAccess(request).catch(() => undefined);
    const blocked = blockedKind(systemStatus, request);
    if (blocked) {
      throw new MediaAccessError(
        `${mediaKindLabel(blocked)} access is disabled in system settings.`,
        blocked,
        'system-blocked',
      );
    }
  }

  // A permission prompt needs time for the user to answer; an already-granted
  // (or unqueryable) request that never settles is likely a wedged browser.
  const timeoutMs =
    options.timeoutMs ??
    (awaitingPrompt ? MEDIA_PERMISSION_PROMPT_TIMEOUT_MS : MEDIA_REQUEST_TIMEOUT_MS);
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const mediaRequest = Promise.resolve().then(() => navigator.mediaDevices.getUserMedia(constraints));
  // A timed-out request can still resolve later; release any late stream so
  // the microphone/camera isn't left captured invisibly, and swallow its
  // rejection so it doesn't surface as an unhandled promise rejection.
  mediaRequest.then(
    (stream) => {
      if (timedOut) stopStream(stream);
    },
    () => {},
  );

  try {
    return await Promise.race([
      mediaRequest,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          const label = request.audio && request.video ? 'microphone and camera' : request.video ? 'camera' : 'microphone';
          reject(
            new MediaAccessError(
              `The browser took too long to answer the ${label} request. Check the site permissions and try again.`,
              null,
              'timeout',
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } catch (error) {
    throw await classifyGetUserMediaError(error, request, systemStatus);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Non-capturing permission/hardware check used before starting, accepting or
 * recording a call. It refuses when the browser says access is denied or when a
 * granted kind has no hardware at all, so callers get a clear reason before a
 * call is placed. Live capture still confirms access via requestUserMedia.
 */
export async function ensureCallPermissions(type: 'audio' | 'video'): Promise<void> {
  const supportIssue = mediaSupportIssue();
  if (supportIssue) throw new MediaAccessError(supportIssue, null, supportReason());

  const kinds: MediaAccessKind[] =
    type === 'video' ? ['microphone', 'camera'] : ['microphone'];
  const states = await Promise.all(kinds.map((kind) => queryMediaPermission(kind)));
  const denied = kinds.filter((_, index) => states[index] === 'denied');
  if (denied.length > 0) {
    const single = denied.length === 1 && canOpenMediaSettings() ? denied[0] : null;
    throw new MediaAccessError(blockedMessageForKinds(denied), single, 'browser-blocked');
  }

  // When a permission is already granted, the device list is reliable enough
  // to detect missing hardware before requesting capture. While permission is
  // still "prompt" the browser may hide the list, so let getUserMedia answer.
  const devices = await enumerateInputs();
  if (!devices) return;
  for (let i = 0; i < kinds.length; i += 1) {
    const kind = kinds[i];
    if (states[i] !== 'granted') continue;
    const expected = kind === 'microphone' ? 'audioinput' : 'videoinput';
    if (!devices.some((device) => device.kind === expected)) {
      throw new MediaAccessError(
        kind === 'camera' ? 'No camera was found on this device.' : 'No microphone was found on this device.',
        null,
        'missing-device',
      );
    }
  }
}

export function mediaErrorDetails(error: unknown): {
  message: string;
  settingsKind: MediaAccessKind | null;
} {
  if (error instanceof MediaAccessError) {
    return { message: error.message, settingsKind: error.settingsKind };
  }
  return { message: 'Chirpergram could not start the microphone or camera.', settingsKind: null };
}

export function openMediaSettings(kind: MediaAccessKind) {
  desktopBridge()?.openMediaSettings?.(kind);
}
