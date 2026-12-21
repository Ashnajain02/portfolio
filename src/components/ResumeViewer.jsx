import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { SPRING } from '../animations';
import ResumeDownloadLink from './ResumeDownloadLink';
import ResumePage from './ResumePage';
import WindowCloseButton from './WindowCloseButton';

export default function ResumeViewer({ isOpen, onClose, style, zIndex, onFocus }) {
  const dragControls = useDragControls();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="resume-viewer"
          style={{ ...style, zIndex }}
          drag
          dragMomentum={false}
          dragListener={false}
          dragControls={dragControls}
          onPointerDown={onFocus}
          initial={{ opacity: 0, scale: 0.8, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 30 }}
          transition={SPRING.window}
        >
          <div
            className="resume-viewer-titlebar"
            onPointerDown={(e) => dragControls.start(e)}
            style={{ cursor: 'grab', touchAction: 'none' }}
          >
            <WindowCloseButton label="resume" onClose={onClose} />
            <span className="window-title">Resume.pdf</span>
            <ResumeDownloadLink />
          </div>
          <div className="resume-viewer-body">
            <ResumePage />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
