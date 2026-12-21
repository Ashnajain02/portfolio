import { useEffect, useState } from 'react';

const read = () => ({
  height: window.visualViewport?.height ?? window.innerHeight,
  offsetTop: window.visualViewport?.offsetTop ?? 0,
});

/**
 * The part of the page that is really visible. On iOS the keyboard covers the
 * page instead of shrinking it, so this is the only way to stay above it.
 */
export function useVisualViewport() {
  const [viewport, setViewport] = useState(read);

  useEffect(() => {
    const target = window.visualViewport ?? window;
    const update = () => setViewport(read());
    target.addEventListener('resize', update);
    target.addEventListener('scroll', update);
    return () => {
      target.removeEventListener('resize', update);
      target.removeEventListener('scroll', update);
    };
  }, []);

  return viewport;
}
