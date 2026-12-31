import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWordGame } from './useWordGame';
import { createLevel } from './rules';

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

  it('deals the extra letter to a board saved before 9x9 got ten', () => {
    const first = renderHook(() => useWordGame());
    act(() => first.result.current.start());
    first.unmount();
    const save = JSON.parse(localStorage.getItem('brixord-save'));
    const old = createLevel(save.date, 6, 40);
    localStorage.setItem('brixord-save', JSON.stringify({
      ...save,
      state: { ...old, rackSize: 9, rack: old.rack.slice(0, 9) },
    }));

    const second = renderHook(() => useWordGame());
    expect(second.result.current.state.rack.filter(Boolean).length).toBe(10);
  });

  it('sells twenty more seconds for points', () => {
    const first = renderHook(() => useWordGame());
    act(() => first.result.current.start());
    first.unmount();
    const save = JSON.parse(localStorage.getItem('brixord-save'));
    localStorage.setItem('brixord-save', JSON.stringify({ ...save, state: { ...save.state, score: 20 } }));

    const { result } = renderHook(() => useWordGame());
    act(() => result.current.resume());
    const before = result.current.timeLeft;
    act(() => result.current.addTime());
    expect(result.current.timeLeft).toBe(before + 20);
    expect(result.current.state.score).toBe(15);
    act(() => result.current.addTime());
    expect(result.current.state.score).toBe(9);
    act(() => result.current.addTime());
    expect(result.current.state.score).toBe(2);
    act(() => result.current.addTime()); // 8 points is more than the 2 left
    expect(result.current.state.score).toBe(2);
    expect(result.current.timeLeft).toBe(before + 60);
  });
});
