import { useEffect, useState, useSyncExternalStore } from 'react';

export const LAST_STEP = 4;
const INTRO_DELAY_MS = 900;
const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

const prefersReducedMotion = () => window.matchMedia?.(QUERY).matches ?? false;

export function useSceneStep(trackRef) {
  const reducedMotion = useSyncExternalStore(subscribe, prefersReducedMotion);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reducedMotion) return undefined;
    let frame = 0;
    let furthest = 0;

    const show = (next) => {
      furthest = Math.max(furthest, next);
      setStep(furthest);
    };

    const measure = () => {
      frame = 0;
      const track = trackRef.current;
      const stage = track.firstElementChild;
      const distance = track.offsetHeight - stage.offsetHeight;
      if (distance <= 0) return;
      const stuckAt = parseFloat(getComputedStyle(stage).top) || 0;
      const progress = (stuckAt - track.getBoundingClientRect().top) / distance;
      if (progress > 0) show(Math.min(LAST_STEP, 1 + Math.floor(progress * LAST_STEP)));
    };

    const onScroll = () => {
      frame ||= requestAnimationFrame(measure);
    };

    const intro = setTimeout(() => show(1), INTRO_DELAY_MS);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      clearTimeout(intro);
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion, trackRef]);

  return reducedMotion ? LAST_STEP : step;
}
