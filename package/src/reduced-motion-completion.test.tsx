import { MantineProvider } from '@mantine/core';
import { act, render, renderHook } from '@testing-library/react';
import React, { useState } from 'react';
import { Morphing } from './Morphing/Morphing';
import { useMorphing } from './Morphing/use-morphing';
import { SplitFlap } from './SplitFlap/SplitFlap';

function Provider({ children }: { children: React.ReactNode }) {
  return <MantineProvider env="test">{children}</MantineProvider>;
}

// Each case: the component and how long its default animation of "STOP 0" lasts, in ms
const CASES = [
  ['Morphing', Morphing, 1000],
  // five more characters 80 ms apart, then 37 flips and the settle at 300 ms each
  ['SplitFlap', SplitFlap, 5 * 80 + 38 * 300],
] as const;

describe.each(CASES)('%s with prefers-reduced-motion', (_name, Component: any, duration) => {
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

  const wait = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });

  it.each([false, true])(
    'keeps the pace when onCompleted changes the value (Strict Mode: %s)',
    (strict) => {
      const onCompleted = jest.fn();

      function Cycle() {
        const [stop, setStop] = useState(0);
        return (
          <Component
            value={`STOP ${stop}`}
            onCompleted={() => {
              onCompleted();
              // Capped: a handler called at once would otherwise recurse without end
              if (onCompleted.mock.calls.length < 5) {
                setStop((previous) => previous + 1);
              }
            }}
          />
        );
      }

      render(<Cycle />, { wrapper: Provider, reactStrictMode: strict });
      wait(duration - 1);
      expect(onCompleted).not.toHaveBeenCalled();
      wait(1);
      expect(onCompleted).toHaveBeenCalledTimes(1);
      wait(duration);
      expect(onCompleted).toHaveBeenCalledTimes(2);
    }
  );

  it('does not call onCompleted after unmount', () => {
    const onCompleted = jest.fn();
    const { unmount } = render(<Component value="STOP 0" onCompleted={onCompleted} />, {
      wrapper: Provider,
    });
    unmount();
    wait(20000);

    expect(onCompleted).not.toHaveBeenCalled();
  });
});

describe('Morphing with a parent that renders often', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([false, true])('still completes an inline onCompleted (Strict Mode: %s)', (strict) => {
    jest.useFakeTimers();
    const onCompleted = jest.fn();
    const element = () => <Morphing value="ROME" onCompleted={() => onCompleted()} />;
    const { rerender } = render(element(), { wrapper: Provider, reactStrictMode: strict });
    // Every 500 ms, twice as often as the 1000 ms morph lasts
    for (let i = 0; i < 6; i += 1) {
      act(() => {
        jest.advanceTimersByTime(500);
      });
      rerender(element());
    }

    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});

describe('Morphing with a morph still running', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    jest.useRealTimers();
    window.matchMedia = originalMatchMedia;
  });

  const wait = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });

  // The characters on screen, in their places: aria-label follows the prop, so it proves nothing
  const drawn = (container: HTMLElement) =>
    Array.from(container.querySelectorAll<HTMLElement>('[data-morph-state]'))
      .filter((character) => character.dataset.morphState !== 'exiting')
      .sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left))
      .map((character) => character.textContent)
      .join('');

  it('ends on the value it went back to', () => {
    jest.useFakeTimers();
    const onCompleted = jest.fn();
    const element = (value: string) => <Morphing value={value} onCompleted={() => onCompleted()} />;
    const { container, rerender } = render(element('ROME'), { wrapper: Provider });
    wait(1000);
    onCompleted.mockClear();

    rerender(element('ROMEX'));
    wait(400);
    rerender(element('ROME'));
    wait(2000);

    expect(drawn(container)).toBe('ROME');
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'does not complete after animate turns false (reduced motion: %s)',
    (reduced) => {
      jest.useFakeTimers();
      window.matchMedia = jest.fn().mockImplementation((query: string) => ({
        matches: reduced && query === '(prefers-reduced-motion: reduce)',
        media: query,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }));
      const onCompleted = jest.fn();
      const element = (value: string, animate: boolean) => (
        <Morphing value={value} animate={animate} onCompleted={onCompleted} />
      );
      const { rerender } = render(element('ROME', true), { wrapper: Provider });
      wait(2000);
      onCompleted.mockClear();

      rerender(element('MILAN', true));
      wait(400);
      rerender(element('MILAN', false));
      wait(5000);

      expect(onCompleted).not.toHaveBeenCalled();
    }
  );
});

describe('useMorphing with animate turned off mid-morph', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('stops reporting isAnimating', () => {
    jest.useFakeTimers();
    const { result, rerender } = renderHook(
      (props: { value: string; animate: boolean }) => useMorphing(props),
      { initialProps: { value: 'Hello', animate: true } }
    );
    rerender({ value: 'World', animate: true });
    expect(result.current.isAnimating).toBe(true);
    rerender({ value: 'World', animate: false });

    expect(result.current.isAnimating).toBe(false);
  });
});
