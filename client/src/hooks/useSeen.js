import { useEffect, useState } from 'react';

export function useSeen(ref, threshold = 0.35) {
  const [seen, setSeen] = useState(() => !('IntersectionObserver' in window));

  useEffect(() => {
    if (seen) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, seen, threshold]);

  return seen;
}
