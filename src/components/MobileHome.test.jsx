import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatProvider } from '../hooks/useChat';
import MobileHome from './MobileHome';

const renderHome = () =>
  render(
    <ChatProvider>
      <MobileHome />
    </ChatProvider>,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '');
});

describe('MobileHome', () => {
  it.each([
    ['Echo', 'Echo'],
    ['Photos', 'Photos'],
    ['Resume', 'Resume'],
  ])('opens %s full screen and goes home again', async (label, title) => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('dialog', { name: title })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Its history entry is gone too, so "back" now leaves the site
    await waitFor(() => expect(window.history.state?.mobileApp).toBeUndefined());
  });

  it("closes an app with the phone's back button", async () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    window.history.back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('sends a suggested question', async () => {
    const reply =
      'data: {"type":"token","data":"Hi there"}\n\ndata: {"type":"done","data":null}\n\n';
    const fetchMock = vi.fn(async () => new Response(reply));
    vi.stubGlobal('fetch', fetchMock);
    renderHome();
    fireEvent.click(screen.getByText('ask me anything'));
    fireEvent.click(screen.getByText('Tell me about this website'));

    expect(await screen.findByText('Hi there')).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).message).toBe('Tell me about this website');
    expect(screen.queryByText('What do you do for work?')).toBeNull();
  });
});
