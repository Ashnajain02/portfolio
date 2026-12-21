import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Manages a queue of notification toasts. Two responsibilities:
 *  - Push a one-off toast (`push(toast)`) — e.g. context-menu "About" click.
 *  - Optionally play a one-shot intro sequence after a trigger flips
 *    (`startSequenceWhen(condition, toasts, { initialDelay, stagger })`)
 *    — used for the post-splash welcome tips.
 *
 * Each toast object gets a unique id assigned here so callers don't
 * have to. Each Notification component owns its own auto-dismiss timer.
 */
let nextId = 0;
const generateId = () => ++nextId;

export function useToastQueue() {
  const [toasts, setToasts] = useState([]);
  const sequenceTimerRef = useRef(null);
  const sequencePlayedRef = useRef(false);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((toast) => {
    setToasts((prev) => [...prev, { ...toast, id: generateId() }]);
  }, []);

  useEffect(() => {
    return () => {
      if (sequenceTimerRef.current) clearTimeout(sequenceTimerRef.current);
    };
  }, []);

  const startSequenceWhen = useCallback(
    (condition, items, { initialDelay = 1500, stagger = 4000 } = {}) => {
      if (!condition || sequencePlayedRef.current) return;
      sequencePlayedRef.current = true;

      let i = 0;
      const showNext = () => {
        if (i >= items.length) return;
        push(items[i]);
        i++;
        sequenceTimerRef.current = setTimeout(showNext, stagger);
      };
      sequenceTimerRef.current = setTimeout(showNext, initialDelay);
    },
    [push],
  );

  return useMemo(
    () => ({ toasts, push, dismiss, startSequenceWhen }),
    [toasts, push, dismiss, startSequenceWhen],
  );
}
