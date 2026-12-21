import { useEffect, useState } from 'react';

// The desktop's draggable windows need about this much room
const DESKTOP_MIN_WIDTH = 900;
const PHONE_MAX_SHORT_SIDE = 600;

function isMobileViewport() {
  if (window.innerWidth < DESKTOP_MIN_WIDTH) return true;
  // Large phones are wider than that in landscape, but far too short
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return isTouch && Math.min(window.screen.width, window.screen.height) < PHONE_MAX_SHORT_SIDE;
}

/** Whether to show the phone layout instead of the desktop. */
export function useViewportIsMobile() {
  const [isMobile, setIsMobile] = useState(isMobileViewport);

  useEffect(() => {
    const onResize = () => setIsMobile(isMobileViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return isMobile;
}
