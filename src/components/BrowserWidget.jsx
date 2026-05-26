import { useState } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { SPRING } from '../animations';
import Icon from './Icon';

export default function BrowserWidget({ isOpen, onClose, url, title, style, zIndex, onFocus }) {
  const [loaded, setLoaded] = useState(false);
  const dragControls = useDragControls();
  const displayUrl = url.replace('https://', '');

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="browser-widget"
          style={{ ...style, zIndex }}
          drag
          dragMomentum={false}
          dragListener={false}
          dragControls={dragControls}
          onPointerDown={onFocus}
          initial={{ opacity: 0, scale: 0.85, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.85, y: 30 }}
          transition={SPRING.window}
        >
          <div
            className="browser-widget-titlebar"
            onPointerDown={(e) => dragControls.start(e)}
            style={{ cursor: 'grab', touchAction: 'none' }}
          >
            <div className="window-dots">
              <div className="window-dot window-dot--close" onClick={onClose} />
            </div>

            <div className="browser-widget-url">
              <a
                className="browser-widget-url-inner"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <Icon name="lock" size={10} style={{ flexShrink: 0 }} />
                <span>{displayUrl}</span>
              </a>
            </div>

            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="browser-widget-open-btn"
              onClick={(e) => e.stopPropagation()}
            >
              <Icon name="externalLink" size={12} />
            </a>
          </div>

          <div className="browser-widget-viewport">
            {!loaded && (
              <div className="browser-widget-loading">
                <div className="browser-widget-spinner" />
                <span>Loading {displayUrl}...</span>
              </div>
            )}
            <iframe
              src={url}
              title={title}
              className="browser-widget-iframe"
              onLoad={() => setLoaded(true)}
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
              style={{ opacity: loaded ? 1 : 0 }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
