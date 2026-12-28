import { MantineProvider } from '@mantine/core';
import { act, render, renderHook } from '@testing-library/react';
import React from 'react';
import { TextTicker } from './TextTicker';
import { useTextTicker } from './use-text-ticker';

// A stable wrapper: the rerender of @mantine-tests/core's render mounts the tree again
function Provider({ children }: { children: React.ReactNode }) {
  return <MantineProvider env="test">{children}</MantineProvider>;
}

describe('TextTicker with prefers-reduced-motion', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    jest.useFakeTimers();
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  });

  afterEach(() => {
    jest.useRealTimers();
    window.matchMedia = originalMatchMedia;
  });

  // The default reveal lasts 1000 ms (speed 1, no delay)
  const wait = (ms = 1000) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });

  const text = (container: HTMLElement) =>
    container.querySelector('[aria-live="polite"]')?.textContent;

  it.each([false, true])('shows the value on mount (Strict Mode: %s)', (strict) => {
    const onCompleted = jest.fn();
    const ticker = <TextTicker value="HELLO WORLD" onCompleted={onCompleted} />;
    const { container } = render(ticker, { wrapper: Provider, reactStrictMode: strict });

    expect(text(container)).toBe('HELLO WORLD');
    wait(999);
    expect(onCompleted).not.toHaveBeenCalled();
    wait(1);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows the value at once when animate turns true after mount', () => {
    const onCompleted = jest.fn();
    const { container, rerender } = render(
      <TextTicker value="HELLO" animate={false} onCompleted={onCompleted} />,
      { wrapper: Provider }
    );
    rerender(<TextTicker value="HELLO" animate onCompleted={onCompleted} />);

    expect(text(container)).toBe('HELLO');
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows a new value, before and after the completion', () => {
    const onCompleted = jest.fn();
    const element = (value: string) => <TextTicker value={value} onCompleted={onCompleted} />;
    const { container, rerender } = render(element('HELLO'), { wrapper: Provider });
    wait(500);
    rerender(element('WORLD'));

    expect(text(container)).toBe('WORLD');
    wait(999);
    expect(onCompleted).not.toHaveBeenCalled();
    wait(1);
    expect(onCompleted).toHaveBeenCalledTimes(1);

    rerender(element('AGAIN'));
    expect(text(container)).toBe('AGAIN');
  });

  it('shows a new value when reduced motion is requested during the reveal', () => {
    const reduce = window.matchMedia;
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      ...reduce(query),
      matches: false,
    }));
    const element = (value: string) => <TextTicker value={value} />;
    const { container, rerender } = render(element('HELLO'), { wrapper: Provider });
    wait(20);
    window.matchMedia = reduce;
    rerender(element('WORLD'));
    // Long enough for a reveal still running to write the old value back
    wait(1500);

    expect(text(container)).toBe('WORLD');
  });

  it('never shows random characters while animate is false', () => {
    const element = (value: string) => <TextTicker value={value} animate={false} />;
    const { container, rerender } = render(element('HELLO'), { wrapper: Provider });

    expect(text(container)).toBe('HELLO');
    rerender(element('WORLD'));
    expect(text(container)).toBe('WORLD');
  });

  it('completes again for a new value, after the time the reveal would have taken', () => {
    const onCompleted = jest.fn();
    const element = (value: string) => <TextTicker value={value} onCompleted={onCompleted} />;
    const { container, rerender } = render(element('HELLO'), { wrapper: Provider });
    wait();

    rerender(element('WORLD'));
    expect(text(container)).toBe('WORLD');
    wait(999);
    expect(onCompleted).toHaveBeenCalledTimes(1);
    wait(1);
    expect(onCompleted).toHaveBeenCalledTimes(2);
  });

  it('completes once when reduced motion is turned off while the completion is waited for', () => {
    const onCompleted = jest.fn();
    const element = (value: string) => <TextTicker value={value} onCompleted={onCompleted} />;
    const { rerender } = render(element('HELLO'), { wrapper: Provider });
    wait(200);
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    rerender(element('WORLD'));
    wait(4000);

    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('times onCompleted as the scramble would have', () => {
    const onCompleted = jest.fn();
    render(
      <TextTicker
        value="ABC"
        scrambleDuration={400}
        staggerDelay={100}
        onCompleted={onCompleted}
      />,
      { wrapper: Provider }
    );

    wait(599);
    expect(onCompleted).not.toHaveBeenCalled();
    wait(1);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('keeps the pace when onCompleted calls start() again, and stop() ends it', () => {
    let restart = () => {};
    // Capped: a handler called at once would otherwise recurse without end
    const onCompleted: jest.Mock = jest.fn(() => {
      if (onCompleted.mock.calls.length < 5) {
        restart();
      }
    });
    const { result } = renderHook(() =>
      useTextTicker({ value: 'HELLO', animate: false, onCompleted })
    );
    restart = () => result.current.start();

    act(() => {
      result.current.start();
    });
    expect(result.current.text).toBe('HELLO');
    wait();
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(2);

    act(() => {
      result.current.stop();
    });
    wait(5000);
    expect(onCompleted).toHaveBeenCalledTimes(2);
  });
});
