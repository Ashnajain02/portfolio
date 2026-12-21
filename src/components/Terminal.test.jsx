import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatProvider } from '../hooks/useChat';
import Terminal from './Terminal';

const terminal = (
  <ChatProvider>
    <Terminal isOpen onFocus={() => {}} onClose={() => {}} />
  </ChatProvider>
);

function stream(events) {
  const text = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  return new Response(text, { status: 200 });
}

const input = () => screen.getByLabelText('Ask a question');

async function ask(response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => response),
  );
  const { container } = render(terminal);
  fireEvent.change(input(), { target: { value: 'hi' } });
  fireEvent.keyDown(input(), { key: 'Enter' });
  await waitFor(() => input());
  // Let any queued repaint run
  await act(() => new Promise((r) => setTimeout(r, 50)));
  return container.textContent;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Terminal', () => {
  it('shows the reply and its sources', async () => {
    const text = await ask(
      stream([
        { type: 'token', data: 'Hel' },
        { type: 'token', data: 'lo' },
        { type: 'sources', data: ['resume'] },
        { type: 'done', data: null },
      ]),
    );
    expect(text).toContain('Hello');
    expect(text).toContain('[sources: resume]');
  });

  it('keeps an error visible after a partial reply', async () => {
    const text = await ask(
      stream([
        { type: 'token', data: 'partial' },
        { type: 'error', data: 'x' },
      ]),
    );
    expect(text).toContain('partial');
    expect(text).toContain('[reply cut off]');
  });

  it('says so when the stream ends early', async () => {
    expect(await ask(stream([{ type: 'token', data: 'partial' }]))).toContain(
      'connection was lost',
    );
  });

  it('explains rate limiting', async () => {
    expect(await ask(new Response('{}', { status: 429 }))).toContain('wait a minute');
  });

  it('does not send while text is being composed', () => {
    vi.stubGlobal('fetch', vi.fn());
    render(terminal);
    fireEvent.change(input(), { target: { value: 'に' } });
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});
