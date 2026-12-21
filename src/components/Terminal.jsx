import { useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { PROFILE } from '../data/siteConfig';
import { MAX_MESSAGE_LENGTH, useChat } from '../hooks/useChat';
import WindowCloseButton from './WindowCloseButton';

const WELCOME_LINES = [
  { type: 'system', text: `${PROFILE.name.split(' ')[0].toLowerCase()}@portfolio ~ $` },
  { type: 'response', text: `Hey! I'm an AI version of ${PROFILE.name}.` },
  {
    type: 'response',
    text: 'I can talk about my work, projects, code, journal, newsletter, and more.',
  },
  { type: 'system', text: '' },
  { type: 'source', text: 'try: "what AI tool did you review that helps with images?"' },
  { type: 'source', text: '     "how many journal entries have I written this month?"' },
  { type: 'source', text: '     "what is twix and why did you build it?"' },
  { type: 'source', text: '     "tell me about this website"' },
  { type: 'system', text: '' },
];

export default function Terminal({ isOpen, style, zIndex, onFocus, onClose }) {
  const dragControls = useDragControls();
  const { lines: chatLines, input, setInput, isStreaming, hasTokens, sendMessage } = useChat();
  const lines = useMemo(() => [...WELCOME_LINES, ...chatLines], [chatLines]);
  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const wasStreamingRef = useRef(false);

  const scrollToBottom = () => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [lines, isStreaming]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Ready for the next question once a reply is finished
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) inputRef.current?.focus();
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);

  const handleKeyDown = (e) => {
    // While composing (e.g. Japanese), Enter picks a suggestion instead of
    // sending. Safari reports that key press as 229 rather than isComposing.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleBodyClick = () => {
    // Focusing the input would clear text the visitor just selected
    if (!window.getSelection()?.toString()) inputRef.current?.focus();
  };

  const renderLine = (line, i, activeResponseLine) => {
    switch (line.type) {
      case 'prompt':
        return (
          <div key={i} className="terminal-line">
            <span className="terminal-prompt">~ $ </span>
            <span className="terminal-command">{line.text}</span>
          </div>
        );
      case 'response': {
        if (isStreaming && line.id && !line.text) return null;
        const isActive = line === activeResponseLine;
        return (
          <div key={line.id || i} className="terminal-line">
            <span className="terminal-response">{line.text}</span>
            {isActive && <span className="terminal-cursor" />}
          </div>
        );
      }
      case 'source':
        return (
          <div key={i} className="terminal-line">
            <span className="terminal-source">{line.text}</span>
          </div>
        );
      case 'system':
        return line.text ? (
          <div key={i} className="terminal-line">
            <span className="terminal-system">{line.text}</span>
          </div>
        ) : (
          <div key={i} className="terminal-line-spacer" />
        );
      default:
        return null;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="terminal-widget"
          style={{ ...style, zIndex }}
          drag
          dragMomentum={false}
          dragListener={false}
          dragControls={dragControls}
          onPointerDown={onFocus}
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 20 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20 }}
        >
          <div
            className="terminal-header"
            onPointerDown={(e) => dragControls.start(e)}
            style={{ cursor: 'grab', touchAction: 'none' }}
          >
            <WindowCloseButton label="terminal" onClose={onClose} />
            <span className="terminal-header-title">
              ask-{PROFILE.name.split(' ')[0].toLowerCase()}
            </span>
            <div style={{ width: 24 }} />
          </div>
          <div className="terminal-body" ref={bodyRef} onClick={handleBodyClick}>
            {(() => {
              const activeResponseLine = isStreaming ? lines.findLast((l) => l.id) : null;
              return lines.map((line, i) => renderLine(line, i, activeResponseLine));
            })()}

            {/* Active input line */}
            {!isStreaming && (
              <div className="terminal-line terminal-input-line">
                <span className="terminal-prompt">~ $ </span>
                <input
                  ref={inputRef}
                  className="terminal-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="ask me anything..."
                  aria-label="Ask a question"
                  maxLength={MAX_MESSAGE_LENGTH}
                  disabled={isStreaming}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            )}
            {isStreaming && !hasTokens && (
              <div className="terminal-line">
                <span className="terminal-prompt">~ </span>
                <span className="terminal-thinking">thinking</span>
                <span className="terminal-cursor" />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
