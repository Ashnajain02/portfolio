import { useCallback, useEffect, useRef, useState } from 'react';

const appInHistory = () => window.history.state?.mobileApp ?? null;

/**
 * Which full-screen app is open on a phone. Opening one adds a history entry,
 * so the phone's back button or swipe closes it instead of leaving the site.
 */
export function useMobileApp() {
  const [openApp, setOpenApp] = useState(appInHistory);
  const openAppRef = useRef(openApp);

  const show = useCallback((id) => {
    openAppRef.current = id;
    setOpenApp(id);
  }, []);

  useEffect(() => {
    const onPopState = () => show(appInHistory());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [show]);

  const open = useCallback(
    (id) => {
      const state = { mobileApp: id };
      // An entry can be left over when an app opens while another is closing
      if (appInHistory()) window.history.replaceState(state, '');
      else window.history.pushState(state, '');
      show(id);
    },
    [show],
  );

  const close = useCallback(() => show(null), [show]);

  /**
   * Call once the closed app is gone. Any earlier, "back" could go back a page
   * inside an embedded project instead.
   */
  const onClosed = useCallback(() => {
    if (!openAppRef.current && appInHistory()) window.history.back();
  }, []);

  return { openApp, open, close, onClosed };
}
