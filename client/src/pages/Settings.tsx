import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Camera, Monitor, Smartphone, ShieldCheck, LogOut, Loader2, Mic, Video, Gamepad2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../store/auth';
import { LOCALES, useLocale, useT } from '../lib/i18n';
import { deviceStatusTone, useDevices, type DeviceStatus, type DeviceStatusTone, type DeviceStatusValue } from '../store/devices';
import { soundsMuted, setSoundsMuted } from '../lib/sound';
import { playMessageSound } from '../lib/sound';
import { getNotifyPermission, requestNotifyPermission, type NotifyPermission } from '../lib/notify';
import { relativeTime } from '../lib/format';
import {
  isDesktopApp,
  isGameTrackingEnabled,
  setGameTrackingEnabled,
} from '../lib/desktop';
import { canOpenMediaSettings, mediaSupportIssue, openMediaSettings } from '../lib/mediaAccess';
import { toast } from '../store/toast';
import { PageHeader } from '../components/PageHeader';
import type { AuthUser, CallPrivacy, Session } from '../types';
import { buttonClass, cn, ICON_SIZE } from '../lib/ui';
import { IconButton } from '../components/ui';

export function Settings() {
  const user = useAuth((s) => s.user)!;
  const setUser = useAuth((s) => s.setUser);
  const logout = useAuth((s) => s.logout);
  const tr = useT();
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    displayName: user.displayName,
    bio: user.bio ?? '',
    link: user.link ?? '',
    location: user.location ?? '',
    gameStatus: user.gameStatus ?? '',
  });
  const [avatar, setAvatar] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(user.avatarUrl);
  const [bannerPreview, setBannerPreview] = useState(user.bannerUrl);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(soundsMuted());
  const [notifyPermission, setNotifyPermission] = useState<NotifyPermission>(getNotifyPermission);
  const [autoGameActivity, setAutoGameActivity] = useState(isGameTrackingEnabled);

  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (avatarPreview?.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
      if (bannerPreview?.startsWith('blob:')) URL.revokeObjectURL(bannerPreview);
    };
  }, [avatarPreview, bannerPreview]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSavedMsg('');
    try {
      const data = new FormData();
      data.append('displayName', form.displayName);
      data.append('bio', form.bio);
      data.append('link', form.link);
      data.append('location', form.location);
      data.append('gameStatus', form.gameStatus);
      if (avatar) data.append('avatar', avatar);
      if (banner) data.append('banner', banner);

      const { data: res } = await api.patch<{ user: Partial<AuthUser> }>('/users/profile', data);
      const updatedUser = { ...user, ...res.user };
      setUser(updatedUser);
      setForm({
        displayName: updatedUser.displayName,
        bio: updatedUser.bio ?? '',
        link: updatedUser.link ?? '',
        location: updatedUser.location ?? '',
        gameStatus: updatedUser.gameStatus ?? '',
      });
      setAvatarPreview(updatedUser.avatarUrl);
      setBannerPreview(updatedUser.bannerUrl);
      await queryClient.invalidateQueries({ queryKey: ['profile', user.username] });
      setAvatar(null);
      setBanner(null);
      if (avatarInput.current) avatarInput.current.value = '';
      if (bannerInput.current) bannerInput.current.value = '';
      setSavedMsg('Profile saved.');
    } catch (err) {
      setError(errorMessage(err, 'Could not save profile'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-page">
      <PageHeader title="Settings" back />

      <form onSubmit={saveProfile} className="gram-card pb-6">
        <div className="relative h-40 bg-[#111111]">
          {bannerPreview && <img src={bannerPreview} className="h-full w-full object-cover" />}
          <IconButton
            label="Change banner"
            variant="glass"
            size="lg"
            onClick={() => bannerInput.current?.click()}
            className="absolute inset-0 m-auto"
          >
            <Camera size={ICON_SIZE.md} />
          </IconButton>
          <input
            ref={bannerInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setBanner(f);
                setBannerPreview(URL.createObjectURL(f));
              }
            }}
          />
        </div>

        <div className="px-4">
          <div className="relative -mt-12 mb-4 h-24 w-24">
            <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-slate-200 dark:border-[#000000] dark:bg-slate-800">
              {avatarPreview && <img src={avatarPreview} className="h-full w-full object-cover" />}
            </div>
            <IconButton
              label="Change avatar"
              variant="glass"
              onClick={() => avatarInput.current?.click()}
              className="absolute inset-0 m-auto"
            >
              <Camera size={ICON_SIZE.md} />
            </IconButton>
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setAvatar(f);
                  setAvatarPreview(URL.createObjectURL(f));
                }
              }}
            />
          </div>

          <div className="space-y-4">
            <Field label="Name">
              <input
                className="input"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                maxLength={50}
              />
            </Field>
            <Field label="Bio">
              <textarea
                className="input resize-none"
                rows={3}
                value={form.bio}
                maxLength={160}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </Field>
            <Field label="Location">
              <input
                className="input"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                maxLength={50}
              />
            </Field>
            <Field label="Playing now">
              <input
                className="input"
                placeholder="e.g. Valorant — Ranked"
                value={form.gameStatus}
                onChange={(e) => setForm({ ...form, gameStatus: e.target.value })}
                maxLength={60}
              />
            </Field>
            <Field label="Website">
              <input
                className="input"
                placeholder="https://"
                value={form.link}
                onChange={(e) => setForm({ ...form, link: e.target.value })}
              />
            </Field>
          </div>

          {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
          {savedMsg && <p className="mt-3 text-sm text-green-600">{savedMsg}</p>}
          <button className={cn(buttonClass({ variant: 'primary' }), 'mt-4')} disabled={busy}>
            {busy ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>

      {/* Interface language */}
      <section className="gram-card p-4">
        <h2 className="mb-1 text-lg font-semibold">{tr('language')}</h2>
        <p className="mb-3 text-sm text-gray-500">{tr('languageDesc')}</p>
        <div className="flex flex-wrap gap-2">
          {LOCALES.map((l) => (
            <button
              key={l.code}
              onClick={() => setLocale(l.code)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition duration-200 ${
                locale === l.code
                  ? 'border border-brand/60 bg-stone-900 text-brand'
                  : 'bg-black/[0.04] text-slate-600 hover:bg-black/[0.07] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.1]'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </section>

      {/* Notifications */}
      <section className="gram-card p-4">
        <h2 className="mb-3 text-lg font-semibold">Notifications</h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium">Message sounds</p>
            <p className="text-sm text-gray-500">Play a chime when a new direct message arrives.</p>
          </div>
          <button
            role="switch"
            aria-checked={!muted}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundsMuted(next);
              if (!next) playMessageSound(); // preview the sound when enabling
            }}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${
              muted ? 'bg-gray-300 dark:bg-gray-700' : 'bg-brand'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
                muted ? 'left-1' : 'left-6'
              }`}
            />
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <div>
            <p className="font-medium">System notifications</p>
            <p className="text-sm text-gray-500">
              {notifyPermission === 'granted'
                ? 'Enabled for messages and social activity.'
                : notifyPermission === 'denied'
                  ? 'Blocked in browser settings.'
                  : notifyPermission === 'unsupported'
                    ? 'Not supported by this browser.'
                    : 'Show alerts while Chirpergram is in the background.'}
            </p>
          </div>
          {notifyPermission === 'default' && (
            <button
              type="button"
              onClick={async () => setNotifyPermission(await requestNotifyPermission())}
              className={buttonClass({ variant: 'secondary', size: 'sm' })}
            >
              <Bell size={16} />
              Enable
            </button>
          )}
        </div>
      </section>

      <CallPrivacySetting />

      <CallDevices />

      {isDesktopApp() && (
        <section className="gram-card p-4">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
            <Gamepad2 size={20} /> Game activity
          </h2>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Show the game you are playing</p>
              <p className="text-sm text-gray-500">
                Chirpergram checks running process names on this PC and shares only the detected game title.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoGameActivity}
              onClick={() => {
                const next = !autoGameActivity;
                setAutoGameActivity(next);
                setGameTrackingEnabled(next);
              }}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                autoGameActivity ? 'bg-brand' : 'bg-gray-300 dark:bg-gray-700'
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
                  autoGameActivity ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>
        </section>
      )}

      <ChangePassword />

      <ActiveSessions />

      <YourData />

      <section className="p-4">
        <button
          onClick={async () => {
            await logout();
            navigate('/login');
          }}
          className={buttonClass({ variant: 'destructive', fullWidth: true })}
        >
          Log out
        </button>
      </section>
    </div>
  );
}

const CALL_PRIVACY_OPTIONS: { value: CallPrivacy; label: string }[] = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'friends', label: 'Friends (mutual follows)' },
  { value: 'following', label: 'People I follow' },
  { value: 'followers', label: 'People who follow me' },
  { value: 'nobody', label: 'Nobody' },
];

// Who is allowed to ring this account for an incoming voice/video call.
function CallPrivacySetting() {
  const user = useAuth((s) => s.user)!;
  const setUser = useAuth((s) => s.setUser);
  const [value, setValue] = useState<CallPrivacy>(user.callPrivacy ?? 'everyone');
  const [busy, setBusy] = useState(false);

  async function change(next: CallPrivacy) {
    const previous = value;
    setValue(next);
    setBusy(true);
    try {
      const { data } = await api.patch<{ user: Partial<AuthUser> }>('/users/profile', { callPrivacy: next });
      setUser({ ...user, ...data.user });
      toast('Call privacy updated', 'success');
    } catch (err) {
      setValue(previous);
      toast(errorMessage(err, 'Could not update call privacy'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="gram-card p-4">
      <h2 className="mb-1 text-lg font-semibold">Call privacy</h2>
      <p className="mb-3 text-sm text-gray-500">
        Choose who can start voice or video calls with you from Messages.
      </p>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Who can call me</span>
        <select
          className="input"
          value={value}
          disabled={busy}
          onChange={(e) => void change(e.target.value as CallPrivacy)}
        >
          {CALL_PRIVACY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-xs text-gray-500">
        Calls also require an existing direct message conversation and no block between you.
      </p>
    </section>
  );
}

// Call device selection — detects the microphones/cameras present on this PC
// and lets the user choose which ones calls should use (persisted).
const DEVICE_STATUS_LABEL: Record<DeviceStatusValue, string> = {
  idle: 'Not checked',
  checking: 'Checking…',
  active: 'Active',
  blocked: 'Blocked',
  missing: 'Not found',
  error: 'Unavailable',
};

const DEVICE_STATUS_STYLE: Record<
  DeviceStatusTone,
  { dot: string; text: string; box: string }
> = {
  green: {
    dot: 'bg-green-400',
    text: 'text-green-600 dark:text-green-400',
    box: 'border-green-400/30 bg-green-400/5',
  },
  yellow: {
    dot: 'bg-amber-400',
    text: 'text-amber-600 dark:text-amber-300',
    box: 'border-amber-400/30 bg-amber-400/5',
  },
  red: {
    dot: 'bg-red-500',
    text: 'text-red-600 dark:text-red-400',
    box: 'border-red-500/30 bg-red-500/5',
  },
};

function DeviceStatusRow({
  icon,
  label,
  status,
}: {
  icon: React.ReactNode;
  label: string;
  status: DeviceStatus;
}) {
  const tone = deviceStatusTone(status.status);
  const style = DEVICE_STATUS_STYLE[tone];
  const showDetail =
    Boolean(status.detail) && status.status !== 'idle' && status.status !== 'active';
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${style.box}`}
      data-device-status={`${label.toLowerCase()}-${status.status}`}
    >
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
        <span className="text-gray-500 dark:text-gray-400">{icon}</span>
        <span className="text-sm font-medium">{label}</span>
        <span className={`ml-auto text-xs font-semibold ${style.text}`}>
          {DEVICE_STATUS_LABEL[status.status]}
        </span>
      </div>
      {showDetail && <p className={`mt-1 text-xs ${style.text}`}>{status.detail}</p>}
    </div>
  );
}

function CallDevices() {
  const { mics, cams, micId, camId, mic, cam, setMic, setCam, scan, refresh } = useDevices();
  const [loading, setLoading] = useState(false);
  const supportIssue = mediaSupportIssue();

  // List what the browser can see and read current permission state on mount
  // and whenever the window regains focus (e.g. returning from browser site
  // settings after allowing access).
  useEffect(() => {
    if (supportIssue) return;
    void scan();
    const onFocus = () => {
      void scan();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [supportIssue, scan]);

  async function detect() {
    if (supportIssue) return;
    setLoading(true);
    try {
      await refresh();
    } finally {
      setLoading(false);
    }
  }

  const unavailable: DeviceStatus = {
    status: 'blocked',
    detail: supportIssue,
    settingsKind: null,
  };
  const micRow: DeviceStatus = supportIssue ? { ...unavailable, detail: null } : mic;
  const camRow: DeviceStatus = supportIssue ? { ...unavailable, detail: null } : cam;
  const hasDevices = mics.length > 0 || cams.length > 0;
  const verified = !supportIssue && (mic.status === 'active' || cam.status === 'active');
  const micSettingsKind = mic.settingsKind;
  const camSettingsKind = cam.settingsKind;

  return (
    <section className="gram-card p-4">
      <h2 className="mb-1 text-lg font-semibold">Calls &amp; devices</h2>
      <p className="mb-3 text-sm text-gray-500">
        Choose the microphone and camera used for voice and video calls.
      </p>

      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <DeviceStatusRow icon={<Mic size={15} />} label="Microphone" status={micRow} />
          <DeviceStatusRow icon={<Video size={15} />} label="Camera" status={camRow} />
        </div>

        {supportIssue ? (
          <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
            {supportIssue}
          </p>
        ) : (
          <>
            {hasDevices && (
              <div className="space-y-4">
                {mics.length > 0 && (
                  <label className="block">
                    <span className="mb-1 flex items-center gap-2 text-sm text-gray-500">
                      <Mic size={14} /> Microphone
                    </span>
                    <select
                      className="input"
                      value={micId ?? ''}
                      onChange={(e) => setMic(e.target.value || null)}
                    >
                      <option value="">System default</option>
                      {mics.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Microphone ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {cams.length > 0 && (
                  <label className="block">
                    <span className="mb-1 flex items-center gap-2 text-sm text-gray-500">
                      <Video size={14} /> Camera
                    </span>
                    <select
                      className="input"
                      value={camId ?? ''}
                      onChange={(e) => setCam(e.target.value || null)}
                    >
                      <option value="">System default</option>
                      {cams.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            {canOpenMediaSettings() && !supportIssue && (micSettingsKind || camSettingsKind) && (
              <div className="flex flex-wrap gap-2">
                {micSettingsKind && (
                  <button
                    type="button"
                    onClick={() => openMediaSettings('microphone')}
                    className={buttonClass({ variant: 'secondary', size: 'sm' })}
                  >
                    Open microphone settings
                  </button>
                )}
                {camSettingsKind && (
                  <button
                    type="button"
                    onClick={() => openMediaSettings('camera')}
                    className={buttonClass({ variant: 'secondary', size: 'sm' })}
                  >
                    Open camera settings
                  </button>
                )}
              </div>
            )}

            <button
              onClick={detect}
              disabled={loading}
              className={buttonClass({ variant: hasDevices ? 'secondary' : 'primary' })}
            >
              {loading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Mic size={16} />
              )}
              {loading ? 'Detecting…' : verified ? 'Refresh device list' : 'Detect my devices'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

// Friendly "Chrome on Windows" style label from a raw user-agent string.
function describeDevice(ua: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg/.test(ua)
    ? 'Edge'
    : /OPR|Opera/.test(ua)
      ? 'Opera'
      : /Chrome/.test(ua)
        ? 'Chrome'
        : /Firefox/.test(ua)
          ? 'Firefox'
          : /Safari/.test(ua)
            ? 'Safari'
            : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad|iOS/.test(ua)
        ? 'iOS'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  return `${browser} on ${os}`;
}

function isMobileUA(ua: string | null): boolean {
  return !!ua && /Mobile|Android|iPhone|iPad/.test(ua);
}

// Lists the account's active login sessions and lets the user revoke them —
// a key account-security control (paired with server-side token rotation).
function ActiveSessions() {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: sessions, isLoading } = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => (await api.get<{ sessions: Session[] }>('/auth/sessions')).data.sessions,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['sessions'] });

  async function revoke(id: string) {
    setBusyId(id);
    try {
      await api.delete(`/auth/sessions/${id}`);
      await refresh();
    } catch {
      /* ignore */
    } finally {
      setBusyId(null);
    }
  }

  async function revokeOthers() {
    setBusyId('others');
    try {
      await api.delete('/auth/sessions/others');
      await refresh();
    } catch {
      /* ignore */
    } finally {
      setBusyId(null);
    }
  }

  const others = (sessions ?? []).filter((s) => !s.current).length;

  return (
    <section className="gram-card p-4">
      <h2 className="mb-1 text-lg font-semibold">Active sessions</h2>
      <p className="mb-3 text-sm text-gray-500">
        Devices currently signed in to your account. Revoke any you don&apos;t recognise.
      </p>

      {isLoading && (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-500">
          <Loader2 size={16} className="animate-spin" /> Loading sessions…
        </div>
      )}

      <ul className="space-y-2">
        {(sessions ?? []).map((s) => (
          <li
            key={s.id}
            className="flex items-center gap-3 rounded-2xl border border-slate-200/80 p-3 dark:border-white/10"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
              {isMobileUA(s.userAgent) ? <Smartphone size={18} /> : <Monitor size={18} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 truncate font-semibold">
                {describeDevice(s.userAgent)}
                {s.current && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700 dark:bg-green-500/15 dark:text-green-300">
                    <ShieldCheck size={12} /> This device
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-gray-500">
                {s.ip ? `${s.ip} · ` : ''}active {relativeTime(s.lastUsedAt)}
              </p>
            </div>
            {!s.current && (
              <button
                onClick={() => revoke(s.id)}
                disabled={busyId === s.id}
                className={buttonClass({ variant: 'secondary', size: 'sm' })}
              >
                {busyId === s.id ? '…' : 'Revoke'}
              </button>
            )}
          </li>
        ))}
      </ul>

      {others > 0 && (
        <button
          onClick={revokeOthers}
          disabled={busyId === 'others'}
          className={cn(buttonClass({ variant: 'destructive' }), 'mt-3')}
        >
          <LogOut size={16} />
          {busyId === 'others' ? 'Signing out…' : 'Log out of all other devices'}
        </button>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-gray-500">{label}</span>
      {children}
    </label>
  );
}

function ChangePassword() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const hasPassword = user?.hasPassword ?? true;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setError('');
    try {
      await api.post('/auth/change-password', {
        currentPassword: hasPassword ? current : undefined,
        newPassword: next,
      });
      if (user && !hasPassword) setUser({ ...user, hasPassword: true });
      setMsg(hasPassword ? 'Password changed.' : 'Password added.');
      setCurrent('');
      setNext('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="gram-card p-4">
      <h2 className="mb-1 text-lg font-semibold">{hasPassword ? 'Change password' : 'Set password'}</h2>
      {!hasPassword && (
        <p className="mb-3 text-sm text-gray-500">
          Optional: add a password if you also want to sign in without Google.
        </p>
      )}
      <form onSubmit={submit} className="space-y-3">
        {hasPassword && (
          <input
            className="input"
            type="password"
            placeholder="Current password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
        <input
          className="input"
          type="password"
          placeholder="New password (10+ characters, with a number)"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        {msg && <p className="text-sm text-green-600">{msg}</p>}
        <button className={buttonClass({ variant: 'primary' })} disabled={busy || !next || (hasPassword && !current)}>
          {busy ? 'Updating...' : hasPassword ? 'Update password' : 'Add password'}
        </button>
      </form>
    </section>
  );
}

// Privacy rights in-app: download everything we hold, or delete the account.
function YourData() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const hasPassword = user?.hasPassword ?? true;

  async function download() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.get('/account/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err, 'Could not export your data'));
    } finally {
      setBusy(false);
    }
  }

  async function sendCode() {
    setBusy(true);
    setError('');
    try {
      await api.post('/account/delete-code');
      setCodeSent(true);
    } catch (err) {
      setError(errorMessage(err, 'Could not send the code'));
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    setError('');
    try {
      await api.delete('/account', { data: hasPassword ? { password } : { code } });
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the account'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="gram-card p-4">
      <h2 className="mb-1 text-lg font-semibold">Your data &amp; privacy</h2>
      <p className="mb-3 text-sm text-gray-500">
        Download a copy of your data or permanently delete your account. Read the{' '}
        <Link to="/privacy" className="text-brand hover:underline">Privacy Policy</Link> and{' '}
        <Link to="/terms" className="text-brand hover:underline">Terms</Link>.
      </p>
      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button onClick={download} disabled={busy} className={buttonClass({ variant: 'secondary' })}>
          Download my data
        </button>
        {!confirming && (
          <button onClick={() => setConfirming(true)} className={buttonClass({ variant: 'destructive' })}>
            Delete account
          </button>
        )}
      </div>

      {confirming && (
        <div className="mt-4 space-y-3 rounded-xl border border-red-500/30 p-3">
          <p className="text-sm font-medium text-red-500">
            This permanently deletes your profile, posts, messages and sessions. It cannot be undone.
          </p>
          {hasPassword ? (
            <input
              className="input"
              type="password"
              placeholder="Enter your password to confirm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          ) : codeSent ? (
            <input
              className="input"
              inputMode="numeric"
              maxLength={6}
              placeholder="6-digit code from your email"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          ) : (
            <button onClick={sendCode} disabled={busy} className={buttonClass({ variant: 'secondary' })}>
              Email me a confirmation code
            </button>
          )}
          <div className="flex gap-2">
            <button
              onClick={deleteAccount}
              disabled={busy || (hasPassword ? !password : code.length !== 6)}
              className={buttonClass({ variant: 'destructive' })}
            >
              {busy ? 'Deleting...' : 'Permanently delete'}
            </button>
            <button onClick={() => { setConfirming(false); setError(''); }} className={buttonClass({ variant: 'secondary' })}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
