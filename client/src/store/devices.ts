import { create } from 'zustand';
import {
  MediaAccessError,
  blockedMediaMessage,
  canOpenMediaSettings,
  mediaErrorDetails,
  mediaSupportIssue,
  queryMediaPermission,
  requestUserMedia,
  type MediaPermissionState,
} from '../lib/mediaAccess';
import type { MediaAccessKind } from '../lib/desktop';

// Persisted selection of the input devices used for calls. Device ids are
// stable per browser/profile, so remembering them keeps the user's chosen
// microphone/camera across sessions.
const MIC_KEY = 'callMicId';
const CAM_KEY = 'callCamId';

export type DeviceStatusValue = 'idle' | 'checking' | 'active' | 'blocked' | 'missing' | 'error';

export interface DeviceStatus {
  status: DeviceStatusValue;
  detail: string | null;
  settingsKind: MediaAccessKind | null;
}

export type DeviceStatusTone = 'green' | 'yellow' | 'red';

/** Green = verified active, yellow = not checked yet, red = blocked/missing/error. */
export function deviceStatusTone(status: DeviceStatusValue): DeviceStatusTone {
  if (status === 'active') return 'green';
  if (status === 'idle' || status === 'checking') return 'yellow';
  return 'red';
}

interface DeviceState {
  micId: string | null;
  camId: string | null;
  mics: MediaDeviceInfo[];
  cams: MediaDeviceInfo[];
  mic: DeviceStatus;
  cam: DeviceStatus;
  setMic: (id: string | null) => void;
  setCam: (id: string | null) => void;
  /**
   * Lists input devices and reads the current permission state without
   * requesting capture. Safe to call on mount, on window focus and mid-call.
   */
  scan: () => Promise<void>;
  /** Actively verifies one microphone/camera by briefly opening a stream. */
  probe: (kind: MediaAccessKind) => Promise<void>;
  /** Full "Detect my devices": scan, then probe microphone and camera separately. */
  refresh: () => Promise<void>;
}

function idleStatus(): DeviceStatus {
  return { status: 'idle', detail: null, settingsKind: null };
}

function errorStatusFrom(error: unknown): DeviceStatus {
  const details = mediaErrorDetails(error);
  const reason = error instanceof MediaAccessError ? error.reason : 'unknown';
  const status: DeviceStatusValue =
    reason === 'missing-device'
      ? 'missing'
      : reason === 'browser-blocked' ||
          reason === 'system-blocked' ||
          reason === 'insecure' ||
          reason === 'unsupported'
        ? 'blocked'
        : 'error';
  return { status, detail: details.message, settingsKind: details.settingsKind };
}

function stopStream(stream: MediaStream | null | undefined) {
  try {
    stream?.getTracks?.().forEach((track) => track.stop());
  } catch {
    /* already stopped */
  }
}

function deviceKindFor(kind: MediaAccessKind): 'audioinput' | 'videoinput' {
  return kind === 'microphone' ? 'audioinput' : 'videoinput';
}

function missingMessage(kind: MediaAccessKind): string {
  return kind === 'camera'
    ? 'No camera was found on this device.'
    : 'No microphone was found on this device.';
}

export const useDevices = create<DeviceState>((set, get) => {
  async function enumerate(): Promise<{
    mics: MediaDeviceInfo[];
    cams: MediaDeviceInfo[];
    ok: boolean;
  }> {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        return { mics: get().mics, cams: get().cams, ok: false };
      }
      const all = await navigator.mediaDevices.enumerateDevices();
      return {
        mics: all.filter((d) => d.kind === 'audioinput'),
        cams: all.filter((d) => d.kind === 'videoinput'),
        ok: true,
      };
    } catch {
      return { mics: get().mics, cams: get().cams, ok: false };
    }
  }

  function setKindStatus(kind: MediaAccessKind, patch: DeviceStatus) {
    if (kind === 'microphone') set({ mic: patch });
    else set({ cam: patch });
  }

  function scanStatus(
    kind: MediaAccessKind,
    permission: MediaPermissionState,
    enumerated: boolean,
    devices: MediaDeviceInfo[],
  ): DeviceStatus {
    if (permission === 'denied') {
      return {
        status: 'blocked',
        detail: blockedMediaMessage(kind),
        settingsKind: canOpenMediaSettings() ? kind : null,
      };
    }
    if (permission === 'granted' && enumerated && devices.length === 0) {
      return { status: 'missing', detail: missingMessage(kind), settingsKind: null };
    }
    return idleStatus();
  }

  return {
    micId: localStorage.getItem(MIC_KEY) || null,
    camId: localStorage.getItem(CAM_KEY) || null,
    mics: [],
    cams: [],
    mic: idleStatus(),
    cam: idleStatus(),

    setMic: (id) => {
      if (id) localStorage.setItem(MIC_KEY, id);
      else localStorage.removeItem(MIC_KEY);
      set({ micId: id });
    },
    setCam: (id) => {
      if (id) localStorage.setItem(CAM_KEY, id);
      else localStorage.removeItem(CAM_KEY);
      set({ camId: id });
    },

    scan: async () => {
      const supportIssue = mediaSupportIssue();
      if (supportIssue) {
        const blocked: DeviceStatus = { status: 'blocked', detail: supportIssue, settingsKind: null };
        set({ mic: { ...blocked }, cam: { ...blocked }, mics: [], cams: [] });
        return;
      }

      const [micPermission, camPermission] = await Promise.all([
        queryMediaPermission('microphone'),
        queryMediaPermission('camera'),
      ]);
      const { mics, cams, ok } = await enumerate();
      const nextMic = scanStatus('microphone', micPermission, ok, mics);
      const nextCam = scanStatus('camera', camPermission, ok, cams);
      const prev = get();
      set({
        mics,
        cams,
        // Keep a previously verified active device green while permission and
        // hardware are still present; a focus refresh shouldn't downgrade it.
        mic:
          nextMic.status === 'idle' && prev.mic.status === 'active' && micPermission === 'granted'
            ? prev.mic
            : nextMic,
        cam:
          nextCam.status === 'idle' && prev.cam.status === 'active' && camPermission === 'granted'
            ? prev.cam
            : nextCam,
      });
    },

    probe: async (kind) => {
      setKindStatus(kind, { status: 'checking', detail: null, settingsKind: null });

      const supportIssue = mediaSupportIssue();
      if (supportIssue) {
        setKindStatus(kind, {
          status: 'blocked',
          detail: supportIssue,
          settingsKind: null,
        });
        return;
      }

      try {
        const permission = await queryMediaPermission(kind);
        if (permission === 'denied') {
          setKindStatus(kind, {
            status: 'blocked',
            detail: blockedMediaMessage(kind),
            settingsKind: canOpenMediaSettings() ? kind : null,
          });
          return;
        }

        if (permission === 'granted') {
          const { mics, cams, ok } = await enumerate();
          if (ok) {
            set({ mics, cams });
            const devices = deviceKindFor(kind) === 'audioinput' ? mics : cams;
            if (devices.length === 0) {
              setKindStatus(kind, {
                status: 'missing',
                detail: missingMessage(kind),
                settingsKind: null,
              });
              return;
            }
          }
        }

        const stream = await requestUserMedia(
          kind === 'microphone' ? { audio: true } : { video: true },
        );
        stopStream(stream);
        // Permission may just have been granted; re-enumerate so device labels
        // (which the browser hides until access is allowed) appear.
        const { mics, cams } = await enumerate();
        set({ mics, cams });
        setKindStatus(kind, { status: 'active', detail: null, settingsKind: null });
      } catch (error) {
        setKindStatus(kind, errorStatusFrom(error));
      }
    },

    refresh: async () => {
      await get().scan();
      if (mediaSupportIssue()) return;
      // Probe independently and sequentially: a blocked/missing camera must
      // not hide a working microphone, and the user gets one prompt at a time.
      await get().probe('microphone');
      await get().probe('camera');
    },
  };
});
