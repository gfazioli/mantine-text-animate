import { act, renderHook } from '@testing-library/react';
import { useTypewriter, type TypewriterBaseProps } from './use-typewriter';

describe('useTypewriter with prefers-reduced-motion', () => {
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

  const setup = (props: TypewriterBaseProps, reactStrictMode = false) =>
    renderHook((options: TypewriterBaseProps) => useTypewriter(options), {
      initialProps: props,
      reactStrictMode,
    });

  // "Hello World" is 11 characters at 30 ms each
  it.each([false, true])('shows the whole text and times onTypeEnd (Strict Mode: %s)', (strict) => {
    const onTypeEnd = jest.fn();
    const { result } = setup({ value: 'Hello World', loop: false, onTypeEnd }, strict);

    expect(result.current.text).toBe('Hello World');
    wait(329);
    expect(result.current.text).toBe('Hello World');
    expect(onTypeEnd).not.toHaveBeenCalled();
    wait(1);
    expect(onTypeEnd).toHaveBeenCalledTimes(1);
  });

  it('shows every line in multiline mode, with nothing typed after them', () => {
    const { result } = setup({ value: ['One', 'Two'], multiline: true });
    wait(10000);

    expect(result.current.text).toEqual(['One', 'Two', '']);
  });

  it('shows a new value at once, restarting a completion still waited for', () => {
    const onTypeEnd = jest.fn();
    const { result, rerender } = setup({ value: 'Hello', onTypeEnd });
    wait(100);
    rerender({ value: 'Goodbye', onTypeEnd });

    expect(result.current.text).toBe('Goodbye');
    wait(209);
    expect(onTypeEnd).not.toHaveBeenCalled();
    wait(1);
    expect(onTypeEnd).toHaveBeenCalledTimes(1);

    rerender({ value: 'Again', onTypeEnd });
    wait(10000);
    expect(result.current.text).toBe('Again');
    expect(onTypeEnd).toHaveBeenCalledTimes(1);
  });

  it('shows the text at once when animate turns true again, and after reset() and start()', () => {
    const onTypeEnd = jest.fn();
    const { result, rerender } = setup({ value: 'Hello', onTypeEnd });
    rerender({ value: 'Hello', animate: false, onTypeEnd });
    wait(10000);
    expect(result.current.text).toBe('');
    expect(onTypeEnd).not.toHaveBeenCalled();

    rerender({ value: 'Hello', animate: true, onTypeEnd });
    expect(result.current.text).toBe('Hello');

    act(() => {
      result.current.reset();
    });
    expect(result.current.text).toBe('Hello');

    act(() => {
      result.current.stop();
    });
    wait(10000);
    expect(onTypeEnd).not.toHaveBeenCalled();

    act(() => {
      result.current.start();
    });
    wait(150);
    expect(onTypeEnd).toHaveBeenCalledTimes(1);
  });
});
