import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useVisualViewport } from '../hooks/useVisualViewport';
import Icon from './Icon';

/** One full-screen app: a title bar with a way back, and its content. */
export default function MobileAppScreen({ title, action, dark, onClose, children }) {
  const { height, offsetTop } = useVisualViewport();
  const ref = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previous?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  // Safari shows the page's own background around the keyboard and toolbars
  useEffect(() => {
    if (!dark) return;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const previous = themeColor?.content;
    document.documentElement.classList.add('mobile-dark');
    if (themeColor) themeColor.content = '#1a1a1a';
    return () => {
      document.documentElement.classList.remove('mobile-dark');
      if (themeColor) themeColor.content = previous;
    };
  }, [dark]);

  return (
    <motion.div
      ref={ref}
      className={`mobile-app ${dark ? 'mobile-app--dark' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      style={{ height, top: offsetTop }}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ duration: 0.18 }}
    >
      <header className="mobile-app-bar">
        <button type="button" className="mobile-app-back" onClick={onClose}>
          <Icon name="back" size={20} />
          Home
        </button>
        <span className="mobile-app-title">{title}</span>
        <div className="mobile-app-action">{action}</div>
      </header>
      <div className="mobile-app-content">{children}</div>
    </motion.div>
  );
}
