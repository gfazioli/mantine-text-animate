import { render } from '@mantine-tests/core';
import { MantineProvider } from '@mantine/core';
import { render as renderInProvider } from '@testing-library/react';
import React from 'react';
import { NumberTicker } from './NumberTicker';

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

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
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
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows the final value on mount when animate is true', () => {
    mockReducedMotion(true);
    const onCompleted = jest.fn();
    const { container } = renderInProvider(<NumberTicker value={100} onCompleted={onCompleted} />, {
      wrapper: Provider,
    });

    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('100');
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
    onCompleted.mockClear();

    rerender(<NumberTicker value={250} onCompleted={onCompleted} />);

    expect(text()).toBe('250');
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});
