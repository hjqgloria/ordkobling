import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWordGame } from './useWordGame';

describe('useWordGame keeps the day\'s game', () => {
  beforeEach(() => localStorage.clear());

  it('starts fresh without a save', () => {
    const { result } = renderHook(() => useWordGame());
    expect(result.current.phase).toBe('start');
  });

  it('comes back paused on the same board after leaving', () => {
    const first = renderHook(() => useWordGame());
    act(() => first.result.current.start());
    act(() => first.result.current.move({ zone: 'rack', index: 0 }, { zone: 'board', index: 0 }));
    const board = first.result.current.state.board;
    expect(board[0]).toBeTruthy();
    first.unmount();

    const second = renderHook(() => useWordGame());
    expect(second.result.current.phase).toBe('paused');
    expect(second.result.current.state.board).toEqual(board);
    act(() => second.result.current.resume());
    expect(second.result.current.phase).toBe('play');
  });

  it('ignores a save from another day', () => {
    const first = renderHook(() => useWordGame());
    act(() => first.result.current.start());
    first.unmount();
    const save = JSON.parse(localStorage.getItem('brixord-save'));
    localStorage.setItem('brixord-save', JSON.stringify({ ...save, date: '2000-01-01' }));

    const second = renderHook(() => useWordGame());
    expect(second.result.current.phase).toBe('start');
  });
});
