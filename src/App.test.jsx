import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
});

describe('App', () => {
  it('keeps the chat when the window gets narrow and wide again', () => {
    render(<App />);
    const input = screen.getByLabelText('Ask a question');
    fireEvent.change(input, { target: { value: 'draft' } });

    resize(600);
    expect(screen.getByText(/full interactive desktop/)).toBeTruthy();
    resize(1280);

    expect(screen.queryByText(/full interactive desktop/)).toBeNull();
    expect(screen.getByLabelText('Ask a question').value).toBe('draft');
  });

  it('does not load the desktop on mobile', () => {
    resize(600);
    render(<App />);
    expect(screen.queryByLabelText('Ask a question')).toBeNull();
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
