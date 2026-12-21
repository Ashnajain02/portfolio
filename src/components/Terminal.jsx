import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { PROFILE } from '../data/siteConfig';
import { CHAT_API_URL } from '../config';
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

const MAX_MESSAGE_LENGTH = 2000; // enforced by the server too

/** An error whose message is meant for the visitor. */
class ChatError extends Error {}

const CONNECTION_ERROR = "Couldn't reach the chat server. Please try again in a moment.";

function httpErrorMessage(status) {
  if (status === 429) return "That's a lot of questions! Please wait a minute and try again.";
  if (status === 400) return "That message couldn't be sent. Try rephrasing or shortening it.";
  return 'The chat is having trouble right now. Please try again in a moment.';
}

export default function Terminal({ isOpen, style, zIndex, onFocus, onClose }) {
  const dragControls = useDragControls();
  const [lines, setLines] = useState(WELCOME_LINES);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [hasTokens, setHasTokens] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const rafRef = useRef(null);
  const abortRef = useRef(null);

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

  // Stop generating a reply nobody will see
  useEffect(
    () => () => {
      abortRef.current?.abort();
      cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || isStreaming) return;

    // Add user input line
    setLines((prev) => [...prev, { type: 'prompt', text }]);
    setInput('');
    setIsStreaming(true);
    setHasTokens(false);

    // Add empty response line that we'll stream into
    const responseId = Date.now();
    setLines((prev) => [...prev, { type: 'response', text: '', id: responseId }]);

    const controller = new AbortController();
    abortRef.current = controller;
    let content = '';

    const setResponse = (value) =>
      setLines((prev) => prev.map((l) => (l.id === responseId ? { ...l, text: value } : l)));
    // A queued repaint must not overwrite the final text
    const setFinalResponse = (value) => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      setResponse(value);
    };

    try {
      if (!CHAT_API_URL) throw new ChatError('The chat is unavailable right now.');

      const fetchChat = () =>
        fetch(`${CHAT_API_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            ...(sessionId && { sessionId }),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
          signal: controller.signal,
        });

      // Retry once on network failure (handles cold starts). Safe to repeat:
      // the server drops a question whose connection closed before the reply.
      let response;
      try {
        response = await fetchChat();
      } catch (err) {
        if (controller.signal.aborted) throw err;
        await new Promise((r) => setTimeout(r, 2000));
        response = await fetchChat();
      }

      if (!response.ok) throw new ChatError(httpErrorMessage(response.status));

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let sources = [];
      let buffer = '';
      let finished = false;

      const handleEvent = (event) => {
        switch (event.type) {
          case 'session':
            setSessionId(event.data);
            break;
          case 'token':
            content += event.data;
            setHasTokens(true);
            // Batch updates via rAF
            rafRef.current ??= requestAnimationFrame(() => {
              rafRef.current = null;
              setResponse(content);
            });
            break;
          case 'sources':
            sources = event.data;
            break;
          case 'done':
            finished = true;
            setFinalResponse(content);
            if (sources.length > 0) {
              setLines((prev) => [
                ...prev,
                { type: 'source', text: `[sources: ${sources.join(', ')}]` },
              ]);
            }
            break;
          case 'error':
            throw new ChatError('Something went wrong. Please try again.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const eventLines = buffer.split('\n');
        buffer = eventLines.pop() || '';

        for (const line of eventLines) {
          if (!line.startsWith('data: ')) continue;
          let event;
          try {
            event = JSON.parse(line.slice(6));
          } catch {
            continue; // skip malformed events
          }
          handleEvent(event);
        }
      }

      if (!finished) throw new ChatError('The connection was lost. Please try again.');
    } catch (err) {
      if (controller.signal.aborted) return;
      const reason = err instanceof ChatError ? err.message : CONNECTION_ERROR;
      // Keep what already arrived, but make clear that it's incomplete
      setFinalResponse(content ? `${content}\n[reply cut off] ${reason}` : reason);
    } finally {
      if (!controller.signal.aborted) {
        setIsStreaming(false);
        setLines((prev) => [...prev, { type: 'system', text: '' }]);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    }
  }, [input, isStreaming, sessionId]);

  const handleKeyDown = (e) => {
    // While composing (e.g. Japanese), Enter picks a suggestion instead of
    // sending. Safari reports that key press as 229 rather than isComposing.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      sendMessage();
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
