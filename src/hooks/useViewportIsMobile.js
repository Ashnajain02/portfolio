import { useEffect, useState } from 'react';

/**
 * Returns true when the viewport is narrower than `breakpoint`. The
 * portfolio's desktop metaphor (draggable windows, terminal, dock)
 * doesn't gracefully degrade below ~900px — callers use this to render
 * a mobile-focused landing instead of a broken miniature desktop.
 */
export function useViewportIsMobile(breakpoint = 900) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window === 'undefined' ? false : window.innerWidth < breakpoint,
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [breakpoint]);

  return isMobile;
}
