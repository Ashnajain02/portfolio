import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import Notification from './components/Notification';

function resize(width) {
  window.innerWidth = width;
  act(() => window.dispatchEvent(new Event('resize')));
}

beforeEach(() => resize(1280));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '');
});

describe('App', () => {
  it('keeps the chat and open windows when the window gets narrow and wide again', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Ask a question'), { target: { value: 'draft' } });
    fireEvent.keyDown(screen.getByLabelText('Open Resume.pdf'), { key: 'Enter' });

    resize(600);
    fireEvent.click(screen.getByText('ask me anything'));
    const chat = within(screen.getByRole('dialog', { name: 'ask-ashna' }));
    expect(chat.getByLabelText('Ask a question').value).toBe('draft');

    resize(1280);
    expect(screen.getByLabelText('Ask a question').value).toBe('draft');
    expect(screen.getByLabelText('Close resume')).toBeTruthy();
  });

  it('does not load the desktop on mobile', () => {
    resize(600);
    const { container } = render(<App />);
    expect(container.querySelector('.desktop-area')).toBeNull();
  });

  it('shows the phone layout on a phone in landscape', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('screen', { width: 956, height: 440 });
    resize(956);
    const { container } = render(<App />);
    expect(container.querySelector('.mobile-home')).toBeTruthy();
  });

  it('opens icons with the keyboard', () => {
    render(<App />);
    fireEvent.keyDown(screen.getByLabelText('Open Resume.pdf'), { key: 'Enter' });
    expect(screen.getByLabelText('Close resume')).toBeTruthy();
  });

  it("leaves the browser's own menu alone in the terminal", () => {
    const { container } = render(<App />);
    // fireEvent returns false when the default action was prevented
    expect(fireEvent.contextMenu(screen.getByLabelText('Ask a question'))).toBe(true);
    expect(fireEvent.contextMenu(container.querySelector('.desktop-area'))).toBe(false);
  });
});

describe('Notification', () => {
  it('disappears after 5s even if its parent re-renders', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { rerender } = render(<Notification id={1} title="a" message="" onDismiss={onDismiss} />);
    vi.advanceTimersByTime(4000);
    rerender(<Notification id={1} title="a" message="" onDismiss={onDismiss} />);
    vi.advanceTimersByTime(1000);
    expect(onDismiss).toHaveBeenCalledWith(1);
  });
});
