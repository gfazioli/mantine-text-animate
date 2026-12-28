import { act, renderHook } from '@testing-library/react';
import { useTextTicker, type UseTextTickerProps } from './use-text-ticker';

describe('useTextTicker when its props change', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // The default reveal lasts 1000 ms (speed 1, no delay): this is well past it
  const wait = (ms = 2000) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });

  const setup = (props: UseTextTickerProps, reactStrictMode = false) =>
    renderHook((options: UseTextTickerProps) => useTextTicker(options), {
      initialProps: props,
      reactStrictMode,
    });

  it.each([false, true])('animates to a new value (Strict Mode: %s)', (strict) => {
    const onCompleted = jest.fn();
    const { result, rerender } = setup({ value: 'HELLO', onCompleted }, strict);
    wait();

    rerender({ value: 'GOODBYE', onCompleted });
    expect(result.current.isAnimating).toBe(true);
    wait();

    expect(result.current.text).toBe('GOODBYE');
    expect(result.current.isAnimating).toBe(false);
    expect(onCompleted).toHaveBeenCalledTimes(2);
  });

  it('keeps the value when only the character set changes after the reveal', () => {
    const { result, rerender } = setup({ value: 'HELLO' });
    wait();

    rerender({ value: 'HELLO', characterSet: 'numeric' });
    wait();

    expect(result.current.text).toBe('HELLO');
  });

  it('shows a new value at once after a reveal, when animate is false', () => {
    const onCompleted = jest.fn();
    const { result, rerender } = setup({ value: 'HELLO', onCompleted });
    wait();
    rerender({ value: 'HELLO', animate: false, onCompleted });

    rerender({ value: 'GOODBYE', animate: false, onCompleted });
    wait();

    expect(result.current.text).toBe('GOODBYE');
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('keeps the placeholder before any reveal, when animate is false', () => {
    const { result, rerender } = setup({ value: 'HELLO', animate: false, initialText: 'none' });

    rerender({ value: 'GOODBYE', animate: false, initialText: 'none' });
    wait();

    expect(result.current.text).toBe('');
  });

  it('carries on to the new value when started by hand', () => {
    const scrambleDuration = 2000;
    const { result, rerender } = setup({ value: 'HELLO', animate: false, scrambleDuration });
    act(() => {
      result.current.start();
    });
    wait(200);

    rerender({ value: 'GOODBYE', animate: false, scrambleDuration });
    wait(4000);

    expect(result.current.text).toBe('GOODBYE');
  });

  it('stops when animate turns false as the value changes', () => {
    const onCompleted = jest.fn();
    const props = { value: 'HELLO', scrambleDuration: 2000, onCompleted };
    const { result, rerender } = setup(props);
    wait(200);

    rerender({ ...props, value: 'GOODBYE', animate: false });
    wait(4000);

    expect(result.current.isAnimating).toBe(false);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('stays stopped after stop()', () => {
    const onCompleted = jest.fn();
    const { result } = setup({ value: 'HELLO', scrambleDuration: 2000, onCompleted });
    wait(200);

    act(() => {
      result.current.stop();
    });
    wait(4000);

    expect(result.current.isAnimating).toBe(false);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('shows a new value when a later reveal is interrupted', () => {
    const scrambleDuration = 500;
    const { result, rerender } = setup({ value: 'HELLO', scrambleDuration });
    wait();
    rerender({ value: 'FIFTH', scrambleDuration });
    wait(100);
    rerender({ value: 'FIFTH', animate: false, scrambleDuration });

    rerender({ value: 'SIXTH', animate: false, scrambleDuration });
    wait();

    expect(result.current.text).toBe('SIXTH');
  });

  it('restarts when stop() and start() are called together', () => {
    const onCompleted = jest.fn();
    const { result } = setup({ value: 'HELLO', scrambleDuration: 500, onCompleted });
    wait(200);

    act(() => {
      result.current.stop();
      result.current.start();
    });
    wait();

    expect(result.current.text).toBe('HELLO');
    expect(result.current.isAnimating).toBe(false);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('replays when reset() and start() are called together on a reveal started by hand', () => {
    const onCompleted = jest.fn();
    const props = { value: 'HELLO', animate: false, scrambleDuration: 500, onCompleted };
    const { result } = setup(props);
    act(() => {
      result.current.start();
    });
    wait(200);

    act(() => {
      result.current.reset();
      result.current.start();
    });
    wait();

    expect(result.current.text).toBe('HELLO');
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});
