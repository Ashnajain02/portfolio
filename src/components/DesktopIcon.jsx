import { useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BOOT, SPRING } from '../animations';

const ICON_HOVER = {
  scale: 1.12,
  y: -4,
  transition: { type: 'spring', stiffness: 400, damping: 15 },
};
const ICON_TAP = { scale: 0.9 };

function ClickHint({ show }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="click-hint"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4, transition: { duration: 0.2 } }}
          transition={{ delay: BOOT.clickHint, duration: 0.4 }}
        >
          click me
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Distinguishes a real click from the click event that fires at the end
 * of a drag — Framer Motion fires `onClick` even after a drag, which
 * would otherwise open the window the user was just repositioning.
 */
function useDragClick(onClickAction) {
  const didDrag = useRef(false);
  return {
    onDragStart: () => {
      didDrag.current = true;
    },
    onDragEnd: () => {
      // Reset on next tick so the post-drag click is suppressed but the
      // next genuine click still fires.
      setTimeout(() => {
        didDrag.current = false;
      }, 0);
    },
    onClick: (e) => {
      if (!didDrag.current) onClickAction(e);
    },
  };
}

/**
 * Shared draggable desktop icon. All on-desktop affordances — folders,
 * PDF resume, terminal — use this so behavior (drag, hover, click,
 * staggered entry) stays consistent.
 */
export default function DesktopIcon({
  position,
  index,
  clicked,
  onClickAction,
  className,
  children,
  label,
}) {
  const ref = useRef(null);
  const { onDragStart, onDragEnd, onClick } = useDragClick(() => {
    onClickAction(ref.current?.getBoundingClientRect());
  });

  const handleKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); // Space would scroll
    onClickAction(ref.current?.getBoundingClientRect());
  };

  return (
    <motion.div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`Open ${label}`}
      onKeyDown={handleKeyDown}
      className={`folder-icon ${className || ''}`}
      style={{ left: position.x, top: position.y }}
      drag
      dragMomentum={false}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onClick}
      initial={{ opacity: 0, scale: 0, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ ...SPRING.pop, delay: BOOT.desktopIconBase + index * BOOT.desktopIconStagger }}
      whileHover={ICON_HOVER}
      whileTap={ICON_TAP}
    >
      {children}
      <span className="folder-icon-label">{label}</span>
      <ClickHint show={!clicked} />
    </motion.div>
  );
}
