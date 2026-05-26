import { useCallback, useRef, useState } from 'react';

/**
 * Tracks open state and z-order across desktop windows. Centralizes the
 * "bring to front on click" pattern instead of every component owning
 * its own setState chain.
 *
 * Usage:
 *   const wm = useWindowManager(
 *     { terminal: 10, resume: 11 },          // initial z-indices
 *     { terminal: true },                     // initial open state
 *   );
 *   wm.isOpen('terminal');     // boolean
 *   wm.zIndexOf('resume');     // number
 *   wm.open('resume');         // open + focus
 *   wm.focus('terminal');      // bring to front without opening
 *   wm.close('terminal');
 */
export function useWindowManager(initialZIndices = {}, initialOpen = {}) {
  const [zIndices, setZIndices] = useState(initialZIndices);
  const [openMap, setOpenMap] = useState(initialOpen);

  // Monotonic counter so the most recently focused window always wins.
  const counterRef = useRef(Math.max(0, ...Object.values(initialZIndices), 0));

  const focus = useCallback((id) => {
    counterRef.current += 1;
    const next = counterRef.current;
    setZIndices((prev) => ({ ...prev, [id]: next }));
  }, []);

  const open = useCallback(
    (id) => {
      setOpenMap((prev) => ({ ...prev, [id]: true }));
      focus(id);
    },
    [focus],
  );

  const close = useCallback((id) => {
    setOpenMap((prev) => ({ ...prev, [id]: false }));
  }, []);

  const isOpen = useCallback((id) => !!openMap[id], [openMap]);
  const zIndexOf = useCallback((id) => zIndices[id], [zIndices]);

  return { isOpen, zIndexOf, open, close, focus };
}
