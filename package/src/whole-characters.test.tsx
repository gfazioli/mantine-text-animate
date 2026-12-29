import { render } from '@mantine-tests/core';
import { act } from '@testing-library/react';
import React from 'react';
import { Morphing } from './Morphing/Morphing';
import { Spinner } from './Spinner/Spinner';
import { SplitFlap } from './SplitFlap/SplitFlap';
import { TextTicker } from './TextTicker/TextTicker';
import { Typewriter } from './Typewriter/Typewriter';

// Each is one character for a reader, and between two and eleven code units
const WAVE = '👋🏽';
const FAMILY = '👨‍👩‍👧‍👦';
const FLAG = '🇮🇹';

// Half of an emoji, or an emoji that lost its skin tone, its family or its country
const isBroken = (text: string) =>
  /\p{Surrogate}/u.test(text) ||
  /[\u{1F3FB}-\u{1F3FF}\u200D\u{1F1E6}-\u{1F1FF}]/u.test(
    text.replaceAll(WAVE, '').replaceAll(FAMILY, '').replaceAll(FLAG, '')
  );

describe('characters a reader counts as one', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  /** Runs the animation a frame at a time and collects every text it shows */
  const watch = (read: () => string, ms: number) => {
    const seen = new Set([read()]);
    for (let elapsed = 0; elapsed < ms; elapsed += 10) {
      act(() => {
        jest.advanceTimersByTime(10);
      });
      seen.add(read());
    }
    return [...seen];
  };

  it('Spinner gives each its own place, also in reverse', () => {
    const text = `A${WAVE}B${FAMILY}`;
    const read = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('[style*="rotate"]'), (item) => item.textContent);

    expect(read(render(<Spinner>{text}</Spinner>).container)).toEqual(['A', WAVE, 'B', FAMILY]);
    expect(read(render(<Spinner reverseText>{text}</Spinner>).container)).toEqual([
      FAMILY,
      'B',
      WAVE,
      'A',
    ]);
  });

  it('SplitFlap shows each on one flap, and flips through the ones of its set', () => {
    const { container } = render(
      <SplitFlap value={`A${FLAG}`} characterSet={` A${WAVE}${FLAG}`} flipDuration={20} />
    );
    const root = container.querySelector('[aria-live="polite"]')!;
    const flaps = () => Array.from(root.children, (flap) => flap.firstElementChild!.textContent);

    const seen = watch(() => flaps().join('|'), 1000);

    expect(flaps()).toEqual(['A', FLAG]);
    expect(seen.some((text) => text.includes(WAVE))).toBe(true);
    expect(seen.filter(isBroken)).toEqual([]);
  });

  describe('Morphing', () => {
    const read = (container: HTMLElement) =>
      Array.from(
        container.querySelectorAll<HTMLElement>('[data-morph-state]'),
        (item) => `${item.textContent} ${item.style.left} ${item.dataset.morphState}`
      );
    const width = (container: HTMLElement) =>
      container.querySelector<HTMLElement>('[aria-live="polite"]')!.style.width;

    it('keeps each whole and gives it two columns, like a CJK character', () => {
      const { container } = render(<Morphing value={`${WAVE}a你b`} />);
      act(() => {
        jest.advanceTimersByTime(1100);
      });

      expect(read(container)).toEqual([
        `${WAVE} 0ch static`,
        'a 2ch static',
        '你 3ch static',
        'b 5ch static',
      ]);
      expect(width(container)).toBe('6ch');
    });

    it.each([
      ['a voiced half-width kana', 'ﾊﾞ', 2],
      ['a Thai vowel with its own room', 'กำ', 2],
      ['a decomposed accent', 'e\u0301', 1],
      ['a decomposed Hangul syllable', '\u1112\u1161\u11AB', 2],
    ])('leaves %s the room it takes', (_name, char, columns) => {
      const { container } = render(<Morphing value={`${char}x`} />);

      expect(read(container)[0]).toMatch(`${char} 0ch`);
      expect(read(container)[1]).toMatch(`x ${columns}ch`);
      expect(width(container)).toBe(`${columns + 1}ch`);
    });

    it('moves each as one', () => {
      const { container, rerender } = render(<Morphing value={`Hi ${WAVE}`} />);
      rerender(<Morphing value={`${WAVE} Hi`} />);

      expect(read(container).filter((item) => item.startsWith(WAVE))).toHaveLength(1);
      expect(read(container).filter(isBroken)).toEqual([]);

      act(() => {
        jest.advanceTimersByTime(1100);
      });

      expect(read(container).sort()).toEqual(
        [`${WAVE} 0ch static`, '  2ch static', 'H 3ch static', 'i 4ch static'].sort()
      );
    });
  });

  describe('Typewriter', () => {
    it('types and deletes each in one go', () => {
      const typed: [string, number][] = [];
      const { container } = render(
        <Typewriter
          value={[`a${FAMILY}b`, `${FLAG}!`]}
          delay={50}
          withCursor={false}
          onCharType={(char, index) => typed.push([char, index])}
        />
      );
      const root = container.querySelector('[aria-live="polite"]')!;

      const seen = watch(() => root.textContent!, 400);

      expect(seen).toContain(`a${FAMILY}b`);
      expect(seen).toContain(`${FLAG}!`);
      expect(seen.filter(isBroken)).toEqual([]);
      // The index is still the one of the string, as `pauseAt` and `value[index]` take it
      expect(typed.slice(0, 5)).toEqual([
        ['a', 0],
        [FAMILY, 1],
        ['b', 1 + FAMILY.length],
        [FLAG, 0],
        ['!', FLAG.length],
      ]);
    });

    it('still takes the positions of `pauseAt` from the string', () => {
      const value = `${WAVE}ab`;
      const { container } = render(
        <Typewriter
          value={value}
          loop={false}
          withCursor={false}
          pauseAt={{ [value.indexOf('b')]: 500 }}
        />
      );
      const root = container.querySelector('[aria-live="polite"]')!;

      watch(() => root.textContent!, 400);
      expect(root).toHaveTextContent(`${WAVE}a`);
      watch(() => root.textContent!, 300);
      expect(root).toHaveTextContent(value);
    });
  });

  describe('TextTicker', () => {
    const value = `${WAVE} ab ${FAMILY}`;

    it.each([
      ['reveals', {}],
      ['unscrambles', { scrambleDuration: 100, staggerDelay: 20 }],
    ])('%s each in one go, with as many random characters as it takes', (_name, props) => {
      const { container } = render(
        <TextTicker
          value={value}
          characterSet="custom"
          customCharacters={`${FLAG}x`}
          randomChangeSpeed={5}
          {...props}
        />
      );
      const root = container.querySelector('[aria-live="polite"]')!;

      const seen = watch(() => root.textContent!, 1500);
      const count = (text: string) => Array.from(new Intl.Segmenter().segment(text)).length;

      expect(root.textContent).toBe(value);
      expect(seen.length).toBeGreaterThan(3);
      expect(seen.filter(isBroken)).toEqual([]);
      expect(new Set(seen.map(count))).toEqual(new Set([6]));
    });
  });
});
