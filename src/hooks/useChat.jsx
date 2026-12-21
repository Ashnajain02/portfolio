import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CHAT_API_URL } from '../config';

export const MAX_MESSAGE_LENGTH = 2000; // enforced by the server too

/** An error whose message is meant for the visitor. */
class ChatError extends Error {}

const CONNECTION_ERROR = "Couldn't reach the chat server. Please try again in a moment.";

function httpErrorMessage(status) {
  if (status === 429) return "That's a lot of questions! Please wait a minute and try again.";
  if (status === 400) return "That message couldn't be sent. Try rephrasing or shortening it.";
  return 'The chat is having trouble right now. Please try again in a moment.';
}

const ChatContext = createContext(null);

/**
 * Holds the conversation. It lives above the desktop and mobile layouts, which
 * both show it, so switching between them (rotating, resizing) keeps the chat.
 */
export function ChatProvider({ children }) {
  const [lines, setLines] = useState([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [hasTokens, setHasTokens] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const rafRef = useRef(null);
  const abortRef = useRef(null);

  // Stop generating a reply nobody will see
  useEffect(
    () => () => {
      abortRef.current?.abort();
      cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const sendMessage = useCallback(
    async (question) => {
      const text = question.trim();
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
        }
      }
    },
    [isStreaming, sessionId],
  );

  const chat = useMemo(
    () => ({ lines, input, setInput, isStreaming, hasTokens, sendMessage }),
    [lines, input, isStreaming, hasTokens, sendMessage],
  );

  return <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat() {
  return useContext(ChatContext);
}
