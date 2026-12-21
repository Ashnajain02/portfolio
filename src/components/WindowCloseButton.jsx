/** The red dot in a window's title bar. */
export default function WindowCloseButton({ label, onClose }) {
  return (
    <div className="window-dots">
      <button
        type="button"
        className="window-dot window-dot--close"
        aria-label={`Close ${label}`}
        // Don't let a press on the button start dragging the title bar
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onClose}
      />
    </div>
  );
}
