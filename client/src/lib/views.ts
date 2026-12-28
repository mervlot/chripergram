import { API_ORIGIN, api, getAccessToken } from './api';
import { useAuth } from '../store/auth';

const queue = new Set<string>();
const reported = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let flushing = false;

async function sendBatch(postIds: string[], token: string, keepalive: boolean): Promise<boolean> {
  if (!keepalive) {
    try {
    await api.post('/posts/views', { postIds });
    return true;
    } catch {
    return false;
    }
  }
  try {
    const response = await fetch(`${API_ORIGIN}/api/posts/views`, {
    method: 'POST',
    credentials: 'include',
    keepalive,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ postIds }),
  });
    return response.ok;
  } catch {
    return false;
  }
}

export function trackView(postId: string) {
  if (!useAuth.getState().user || reported.has(postId)) return;
  reported.add(postId);
  queue.add(postId);
  if (queue.size >= 50) void flush(false);
  else if (!timer) timer = setTimeout(() => void flush(false), 4000);
}

async function flush(keepalive: boolean) {
  if (timer) {
    clearTimeout(timer);
    timer = undefined;
  }
  const token = getAccessToken();
  if (flushing) {
    if (keepalive && token && queue.size > 0) {
      const postIds = [...queue].slice(0, 50);
      void sendBatch(postIds, token, true)
        .then((success) => {
          if (success) postIds.forEach((id) => queue.delete(id));
        })
        .catch(() => {});
    }
    return;
  }
  if (queue.size === 0) return;

  if (!token) {
    if (!timer) timer = setTimeout(() => void flush(false), 4000);
    return;
  }

  flushing = true;
  try {
    while (queue.size > 0) {
      const postIds = [...queue].slice(0, 50);
      const success = await sendBatch(postIds, token, keepalive);
      if (!success) break;
      postIds.forEach((id) => queue.delete(id));
    }
  } catch {
    // View delivery is best-effort and must never block scrolling or navigation.
  } finally {
    flushing = false;
    if (queue.size > 0 && !timer) timer = setTimeout(() => void flush(false), 4000);
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush(true);
  });
  window.addEventListener('pagehide', () => void flush(true));
}
