import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWindowManager } from './useWindowManager';

describe('useWindowManager', () => {
  it('reports initial open state and z-indices', () => {
    const { result } = renderHook(() =>
      useWindowManager({ terminal: 10, resume: 11 }, { terminal: true }),
    );
    expect(result.current.isOpen('terminal')).toBe(true);
    expect(result.current.isOpen('resume')).toBe(false);
    expect(result.current.zIndexOf('terminal')).toBe(10);
    expect(result.current.zIndexOf('resume')).toBe(11);
  });

  it('open() sets isOpen true and brings the window to front', () => {
    const { result } = renderHook(() => useWindowManager({ terminal: 10, resume: 11 }));

    act(() => result.current.open('terminal'));

    expect(result.current.isOpen('terminal')).toBe(true);
    // Counter starts at max(10, 11) = 11, so first focus bumps to 12.
    expect(result.current.zIndexOf('terminal')).toBe(12);
  });

  it('focus() bumps z without changing open state', () => {
    const { result } = renderHook(() => useWindowManager({ a: 5, b: 6 }, { a: false }));

    act(() => result.current.focus('a'));

    expect(result.current.isOpen('a')).toBe(false);
    expect(result.current.zIndexOf('a')).toBe(7);
  });

  it('most recently focused window always has the highest z-index', () => {
    const { result } = renderHook(() => useWindowManager({ a: 10, b: 11, c: 12 }));

    act(() => result.current.focus('a'));
    expect(result.current.zIndexOf('a')).toBeGreaterThan(result.current.zIndexOf('b'));
    expect(result.current.zIndexOf('a')).toBeGreaterThan(result.current.zIndexOf('c'));

    act(() => result.current.focus('b'));
    expect(result.current.zIndexOf('b')).toBeGreaterThan(result.current.zIndexOf('a'));
    expect(result.current.zIndexOf('b')).toBeGreaterThan(result.current.zIndexOf('c'));
  });

  it('close() flips open to false but preserves z-index', () => {
    const { result } = renderHook(() => useWindowManager({ a: 5 }, { a: true }));

    act(() => result.current.focus('a'));
    const zAfterFocus = result.current.zIndexOf('a');

    act(() => result.current.close('a'));

    expect(result.current.isOpen('a')).toBe(false);
    expect(result.current.zIndexOf('a')).toBe(zAfterFocus);
  });
});
