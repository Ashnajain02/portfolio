import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { SPRING } from '../animations';
import { toDisplayUrl } from '../data/displayUrl';
import BrowserFrame from './BrowserFrame';
import Icon from './Icon';
import WindowCloseButton from './WindowCloseButton';

export default function BrowserWidget({ isOpen, onClose, url, title, style, zIndex, onFocus }) {
  const dragControls = useDragControls();
  const displayUrl = toDisplayUrl(url);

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

          <BrowserFrame url={url} title={title} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
