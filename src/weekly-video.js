// User-initiated weekly video: audible playback, no autoplay or looping.
import { track } from './analytics.js';

// The dated part of the file name (video_2026-11-02.mp4), so plays can be told apart by week.
function videoWeek(video) {
  const src = video.currentSrc || (video.querySelector('source') || {}).src || '';
  const m = /(\d{4}-\d{2}-\d{2})/.exec(src);
  return m ? m[1] : '';
}

export function initWeeklyVideo(poster) {
  const video = poster.querySelector('#weeklyVideo');
  const button = poster.querySelector('#weeklyVideoPlay');
  const label = poster.querySelector('#weeklyVideoPlayLabel');
  const status = poster.querySelector('#weeklyVideoStatus');
  if (!video || !button || !label || !status) return null;

  poster.classList.add('has-weekly-video');
  video.autoplay = false;
  video.loop = false;
  video.controls = false;
  video.tabIndex = 0;
  let failed = false;

  function showPlay(text) {
    label.textContent = text;
    button.setAttribute('aria-label', text + ": this week's STEM video");
    button.hidden = false;
  }

  async function start() {
    track('video_play', { video: videoWeek(video), from_start: video.ended || video.currentTime < 0.5 });
    status.textContent = '';
    if (failed) {
      failed = false;
      video.load();
    }
    if (video.ended) video.currentTime = 0;
    // Set sound synchronously inside the gesture, before play(), for mobile browsers.
    video.muted = false;
    video.volume = 1;
    video.controls = true;
    try {
      await video.play();
    } catch {
      showPlay('Try playing again with sound');
      status.textContent = 'Playback could not start. Tap play to try again.';
    }
  }

  button.addEventListener('click', start);
  video.addEventListener('play', () => {
    button.hidden = true;
    if (document.activeElement === button) video.focus({ preventScroll: true });
  });
  video.addEventListener('pause', () => {
    showPlay(video.ended ? 'Play again with sound' : 'Resume with sound');
  });
  video.addEventListener('ended', () => {
    track('video_complete', { video: videoWeek(video) });
    // Leave the final frame visible; rewind only on the next deliberate play.
    video.pause();
    showPlay('Play again with sound');
  });
  function showError() {
    failed = true;
    video.pause();
    showPlay('Try playing again with sound');
    status.textContent = 'The video could not be loaded. Please try again.';
  }
  video.addEventListener('error', showError);
  // With <source>, an unavailable file reports on the source, not always the video.
  video.querySelectorAll('source').forEach(source => source.addEventListener('error', showError));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
  });
  return { video, start };
}
