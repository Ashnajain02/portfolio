import { useEffect, useRef } from 'react';
import { PROFILE } from '../data/siteConfig';
import { MAX_MESSAGE_LENGTH, useChat } from '../hooks/useChat';
import Icon from './Icon';

const SUGGESTIONS = [
  'What do you do for work?',
  'What is Twix and why did you build it?',
  'How many journal entries have you written this month?',
  'Tell me about this website',
];

export default function MobileChat() {
  const { lines, input, setInput, isStreaming, hasTokens, sendMessage } = useChat();
  const bodyRef = useRef(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const scrollToEnd = () => {
      body.scrollTop = body.scrollHeight;
    };
    scrollToEnd();
    // The keyboard opening or closing changes the height too
    const observer = window.ResizeObserver && new ResizeObserver(scrollToEnd);
    observer?.observe(body);
    return () => observer?.disconnect();
  }, [lines, isStreaming]);

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="mobile-chat">
      <div className="mobile-chat-body" ref={bodyRef} aria-live="polite">
        <p className="terminal-response">
          Hey! I&apos;m an AI version of {PROFILE.name}. I can talk about my work, projects, code,
          journal, newsletter, and more.
        </p>

        {lines.length === 0 && (
          <div className="mobile-chat-suggestions">
            {SUGGESTIONS.map((question) => (
              <button key={question} type="button" onClick={() => sendMessage(question)}>
                {question}
              </button>
            ))}
          </div>
        )}

        {lines.map((line, i) => {
          if (!line.text) return null;
          if (line.type === 'prompt') {
            return (
              <p key={i} className="terminal-command">
                <span className="terminal-prompt">~ $ </span>
                {line.text}
              </p>
            );
          }
          return (
            <p key={i} className={`terminal-${line.type}`}>
              {line.text}
            </p>
          );
        })}

        {isStreaming && !hasTokens && (
          <p className="terminal-thinking">
            thinking
            <span className="terminal-cursor" />
          </p>
        )}
      </div>

      <form className="mobile-chat-form" onSubmit={handleSubmit}>
        <input
          className="mobile-chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="ask me anything..."
          aria-label="Ask a question"
          maxLength={MAX_MESSAGE_LENGTH}
          autoComplete="off"
          enterKeyHint="send"
        />
        <button
          type="submit"
          className="mobile-chat-send"
          aria-label="Send"
          disabled={isStreaming || !input.trim()}
          // Keep the keyboard open
          onPointerDown={(e) => e.preventDefault()}
        >
          <Icon name="send" size={20} />
        </button>
      </form>
    </div>
  );
}
