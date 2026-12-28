import { render } from '@mantine-tests/core';
import { MantineProvider } from '@mantine/core';
import { act, render as renderInProvider, renderHook } from '@testing-library/react';
import React, { useState } from 'react';
import { NumberTicker } from './NumberTicker';
import { useNumberTicker } from './use-number-ticker';

// A stable wrapper: the rerender of @mantine-tests/core's render mounts the tree again
function Provider({ children }: { children: React.ReactNode }) {
  return <MantineProvider env="test">{children}</MantineProvider>;
}

describe('NumberTicker', () => {
  it('renders without crashing', () => {
    const { container } = render(<NumberTicker value={100} />);
    expect(container).toBeTruthy();
  });

  it('has aria-live="polite" for screen readers', () => {
    const { container } = render(<NumberTicker value={100} />);
    const root = container.querySelector('[aria-live="polite"]');
    expect(root).toBeInTheDocument();
  });

  it('displays start value when animate={false}', () => {
    const { container } = render(<NumberTicker value={100} startValue={0} animate={false} />);
    const ticker = container.querySelector('[aria-live="polite"]');
    expect(ticker?.textContent).toBe('0');
  });

  it('displays formatted number with decimal places', () => {
    const { container } = render(
      <NumberTicker value={42.5} startValue={42.5} animate={false} decimalPlaces={2} />
    );
    const ticker = container.querySelector('[aria-live="polite"]');
    expect(ticker?.textContent).toBe('42.50');
  });
});

describe('NumberTicker with prefers-reduced-motion', () => {
  const originalMatchMedia = window.matchMedia;

  const mockReducedMotion = (prefersReducedMotion: boolean) => {
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: prefersReducedMotion && query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  };

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    window.matchMedia = originalMatchMedia;
  });

  // The default count lasts 1000 ms (speed 1, no delay)
  const wait = (ms = 1000) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });

  it('shows the final value when animate turns true after mount', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { container, rerender } = renderInProvider(
      <NumberTicker value={100} startValue={0} animate={false} onCompleted={onCompleted} />,
      { wrapper: Provider }
    );
    const text = () => container.querySelector('[aria-live="polite"]')?.textContent;

    expect(text()).toBe('0');
    expect(onCompleted).not.toHaveBeenCalled();

    rerender(<NumberTicker value={100} startValue={0} animate onCompleted={onCompleted} />);

    expect(text()).toBe('100');
    wait(999);
    expect(onCompleted).not.toHaveBeenCalled();
    wait(1);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows the final value on mount when animate is true', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { container } = renderInProvider(<NumberTicker value={100} onCompleted={onCompleted} />, {
      wrapper: Provider,
    });

    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('100');
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows a new value at once when the value changes after mount', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { container, rerender } = renderInProvider(
      <NumberTicker value={100} onCompleted={onCompleted} />,
      { wrapper: Provider }
    );
    const text = () => container.querySelector('[aria-live="polite"]')?.textContent;

    expect(text()).toBe('100');
    wait();
    onCompleted.mockClear();

    rerender(<NumberTicker value={250} onCompleted={onCompleted} />);

    expect(text()).toBe('250');
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows the final value once when animate turns true in the same update as value', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { container, rerender } = renderInProvider(
      <NumberTicker value={100} startValue={0} animate={false} onCompleted={onCompleted} />,
      { wrapper: Provider }
    );
    const text = () => container.querySelector('[aria-live="polite"]')?.textContent;

    expect(text()).toBe('0');

    rerender(<NumberTicker value={250} startValue={0} animate onCompleted={onCompleted} />);

    expect(text()).toBe('250');
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows the final value once when animate turns true in the same update as startValue', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { container, rerender } = renderInProvider(
      <NumberTicker value={100} startValue={0} animate={false} onCompleted={onCompleted} />,
      { wrapper: Provider }
    );
    const text = () => container.querySelector('[aria-live="polite"]')?.textContent;

    expect(text()).toBe('0');

    rerender(<NumberTicker value={100} startValue={40} animate onCompleted={onCompleted} />);

    expect(text()).toBe('100');
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows the final value at once when start() is called under reduced motion', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { result } = renderHook(() =>
      useNumberTicker({ value: 100, startValue: 0, animate: false, onCompleted })
    );

    expect(result.current.text).toBe('0');
    expect(result.current.isAnimating).toBe(false);

    act(() => {
      result.current.start();
    });

    expect(result.current.text).toBe('100');
    expect(result.current.isAnimating).toBe(false);
    wait();
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('drops a delayed count still in flight when start() runs after reduced motion is requested', () => {
    mockReducedMotion(false);
    const onCompleted = jest.fn();
    const { result } = renderHook(() =>
      useNumberTicker({ value: 100, startValue: 0, delay: 1, onCompleted })
    );

    expect(result.current.text).toBe('0');
    expect(result.current.isAnimating).toBe(true);

    mockReducedMotion(true);
    act(() => {
      result.current.start();
    });

    expect(result.current.text).toBe('100');
    expect(result.current.isAnimating).toBe(false);
    expect(onCompleted).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(result.current.text).toBe('100');
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('keeps the pace of the count when onCompleted changes the value', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();

    function Cycle() {
      const [value, setValue] = useState(100);
      return (
        <NumberTicker
          value={value}
          onCompleted={() => {
            onCompleted();
            // Capped: a handler called at once would otherwise recurse without end
            if (onCompleted.mock.calls.length < 5) {
              setValue((previous) => previous + 1);
            }
          }}
        />
      );
    }

    renderInProvider(<Cycle />, { wrapper: Provider });
    for (let i = 0; i < 20; i += 1) {
      wait(100);
    }

    expect(onCompleted).toHaveBeenCalledTimes(2);
  });

  it('calls onCompleted once in Strict Mode', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    renderInProvider(<NumberTicker value={100} onCompleted={onCompleted} />, {
      wrapper: Provider,
      reactStrictMode: true,
    });
    wait();

    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('does not call onCompleted after animate turns false or after unmount', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const stopped = renderInProvider(<NumberTicker value={100} onCompleted={onCompleted} />, {
      wrapper: Provider,
    });
    stopped.rerender(<NumberTicker value={100} animate={false} onCompleted={onCompleted} />);
    const unmounted = renderInProvider(<NumberTicker value={100} onCompleted={onCompleted} />, {
      wrapper: Provider,
    });
    unmounted.unmount();
    wait(5000);

    expect(onCompleted).not.toHaveBeenCalled();
  });
});

describe('NumberTicker in Strict Mode', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('counts to the value on mount', () => {
    jest.useFakeTimers();
    const onCompleted = jest.fn();
    const { container } = renderInProvider(<NumberTicker value={100} onCompleted={onCompleted} />, {
      wrapper: Provider,
      reactStrictMode: true,
    });
    for (let i = 0; i < 300; i += 1) {
      act(() => {
        jest.advanceTimersByTime(20);
      });
    }

    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('100');
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});
