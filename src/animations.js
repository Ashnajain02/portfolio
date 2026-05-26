// Centralized animation tuning.
//
// The boot sequence is an implicit timeline driven by Framer Motion's
// `delay` prop across multiple components: splash fades out, then top
// bar / icons / dock / sticky notes animate in over the next ~1.5s.
// All delays live here so adjusting the cadence is a one-file change
// instead of a treasure hunt.

/** Delays (seconds, relative to component mount) for first-mount boot animations. */
export const BOOT = {
  topBar: 2.2,
  desktopIconBase: 2.3,
  desktopIconStagger: 0.1,
  dockItemBase: 2.4,
  dockItemStagger: 0.1,
  stickyNote: [3.2, 3.4, 3.6],
  clickHint: 3.5,
};

/** Reusable spring presets so animations feel consistent across components. */
export const SPRING = {
  /** Default pop-in for icons, sticky notes, tooltips. */
  pop: { type: 'spring', stiffness: 300, damping: 20 },
  /** Slower settle for top bar and "calm" entry animations. */
  settle: { type: 'spring', stiffness: 200, damping: 20 },
  /** Snappy — context menus, dock tooltips. */
  snap: { type: 'spring', stiffness: 400, damping: 25 },
  /** Window-scale openings (terminal, browser, resume). */
  window: { type: 'spring', stiffness: 260, damping: 22 },
};
