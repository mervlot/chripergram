import { useEffect, type RefObject } from 'react';
import { trackView } from '../lib/views';

const VISIBILITY_THRESHOLD = 0.6;
const IMAGE_DWELL_MS = 1500;
const VIDEO_DWELL_SECONDS = 2;

export function usePostImpression(
  ref: RefObject<HTMLElement | null>,
  postId: string,
  enabled = true,
  imageVisible = false,
) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled || typeof IntersectionObserver === 'undefined') return;

    const videos = Array.from(root.querySelectorAll('video'));
    let visible = false;
    let reported = false;
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const playedSeconds = new Map<HTMLVideoElement, number>();
    const lastTimes = new Map<HTMLVideoElement, number>();

    const report = () => {
      if (reported) return;
      reported = true;
      trackView(postId);
    };

    const onTimeUpdate = (event: Event) => {
      const video = event.currentTarget as HTMLVideoElement;
      const currentTime = video.currentTime;
      const previousTime = lastTimes.get(video) ?? currentTime;
      lastTimes.set(video, currentTime);
      if (!visible || video.paused || video.seeking) return;

      const elapsed = currentTime - previousTime;
      if (elapsed > 0 && elapsed <= 1) {
        const total = (playedSeconds.get(video) ?? 0) + elapsed;
        playedSeconds.set(video, total);
        if (total >= VIDEO_DWELL_SECONDS) report();
      }
    };

    for (const video of videos) {
      lastTimes.set(video, video.currentTime);
      video.addEventListener('timeupdate', onTimeUpdate);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= VISIBILITY_THRESHOLD;
        if (!visible) {
          if (dwell) clearTimeout(dwell);
          dwell = undefined;
          playedSeconds.clear();
          for (const video of videos) lastTimes.set(video, video.currentTime);
        } else if ((videos.length === 0 || imageVisible) && !reported && !dwell) {
          dwell = setTimeout(report, IMAGE_DWELL_MS);
        }
      },
      { threshold: [0, VISIBILITY_THRESHOLD, 1] },
    );
    observer.observe(root);

    return () => {
      if (dwell) clearTimeout(dwell);
      observer.disconnect();
      for (const video of videos) video.removeEventListener('timeupdate', onTimeUpdate);
    };
  }, [enabled, imageVisible, postId, ref]);
}
