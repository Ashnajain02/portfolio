import { useState } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { SPRING } from '../animations';
import Icon from './Icon';
import WindowCloseButton from './WindowCloseButton';

/**
 * The page itself. Mounted only while the window is open, so the loading state
 * starts fresh each time.
 */
function BrowserFrame({ url, displayUrl, title }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <>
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
      {/* Browsers don't tell us when a site refuses to be embedded: it "loads"
          as a blank page. So always offer a way out. */}
      <div className="browser-widget-footer">
        Preview blank?{' '}
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open {title} in a new tab
        </a>
      </div>
    </>
  );
}

export default function BrowserWidget({ isOpen, onClose, url, title, style, zIndex, onFocus }) {
  const dragControls = useDragControls();
  const displayUrl = url.replace('https://', '').replace(/\/?(\?.*)?$/, '');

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
            <WindowCloseButton label={title} onClose={onClose} />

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
              aria-label={`Open ${title} in a new tab`}
              onClick={(e) => e.stopPropagation()}
            >
              <Icon name="externalLink" size={12} />
            </a>
          </div>

          <BrowserFrame url={url} displayUrl={displayUrl} title={title} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
