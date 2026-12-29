import { useCallback, useEffect, useRef, useState } from 'react';
import { splitCharacters } from '../group-characters';
import { useDeferredCompletion } from '../use-deferred-completion';

/**
 * State of a character during morphing transition
 */
export type MorphingCharState = 'static' | 'moving' | 'entering' | 'exiting';

/**
 * Represents a single character in the morphing animation
 */
export interface MorphingCharacter {
  /** The character */
  char: string;
  /** Unique key for React reconciliation */
  key: string;
  /** Current animation state */
  state: MorphingCharState;
  /** Starting X position in ch units */
  fromX: number;
  /** Target X position in ch units */
  toX: number;
}

/**
 * Base props shared between Morphing component and useMorphing hook
 */
export interface MorphingBaseProps {
  /**
   * The current target text to morph to
   */
  value: string;

  /**
   * Whether the morphing animation is active
   * @default true
   */
  animate?: boolean;

  /**
   * Transition speed multiplier (higher = faster)
   * @default 1
   */
  speed?: number;

  /**
   * Callback fired when the morphing transition completes
   */
  onCompleted?: () => void;
}

/**
 * Hook props interface extending the base props
 */
export interface UseMorphingProps extends MorphingBaseProps {}

/**
 * Return value interface for the useMorphing hook
 */
export interface UseMorphingResult {
  /** Array of characters with their animation states and positions */
  characters: MorphingCharacter[];
  /** Width of the current value in ch units */
  width: number;
  /** Start or restart the morphing animation */
  start: () => void;
  /** Stop the current animation */
  stop: () => void;
  /** Reset to the current value without animation */
  reset: () => void;
  /** Whether a morphing transition is currently in progress */
  isAnimating: boolean;
}

const EMOJI = /[\p{Emoji_Presentation}\uFE0F]/u;

// East Asian wide characters
const WIDE =
  /[\u1100-\u115F\u2E80-\u9FFF\uA960-\uA97F\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF01-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFF}]/u;

// Drawn on the character before: accents, joiners and the vowels of a decomposed Hangul syllable
const NO_ADVANCE = /[\p{Mn}\p{Me}\p{Cf}\u1160-\u11FF]/u;

/** How many columns of a monospace grid a character takes, counted as a terminal does */
function columnsOf(char: string): number {
  if (EMOJI.test(char)) {
    return 2;
  }

  let columns = 0;
  for (const point of char) {
    if (!NO_ADVANCE.test(point)) {
      columns += WIDE.test(point) ? 2 : 1;
    }
  }
  return columns;
}

interface Cell {
  char: string;
  /** Column where the character starts, in ch units */
  x: number;
}

function layOut(text: string): { cells: Cell[]; width: number } {
  let width = 0;
  const cells = splitCharacters(text).map((char) => {
    const x = width;
    width += columnsOf(char);
    return { char, x };
  });
  return { cells, width };
}

/**
 * The characters of a text at rest
 */
function staticCharacters(text: string, counterRef: { current: number }): MorphingCharacter[] {
  return layOut(text).cells.map(({ char, x }, i) => ({
    char,
    key: `${char}-static-${i}-${counterRef.current++}`,
    state: 'static',
    fromX: x,
    toX: x,
  }));
}

/**
 * Compute the Longest Common Subsequence of two lists of characters
 */
function lcs(a: Cell[], b: Cell[]): string[] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1].char === b[j - 1].char) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to find the LCS
  const result: string[] = [];
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (a[i - 1].char === b[j - 1].char) {
      result.unshift(a[i - 1].char);
      i--;
      j--;
    } else if (dp[i - 1][j] > dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  return result;
}

/**
 * Build the characters array by comparing old and new strings via LCS
 */
function buildCharacters(
  prevValue: string,
  nextValue: string,
  counterRef: { current: number }
): MorphingCharacter[] {
  const prev = layOut(prevValue).cells;
  const next = layOut(nextValue).cells;
  const common = lcs(prev, next);
  const characters: MorphingCharacter[] = [];

  // Track which positions in prev and next are matched to LCS
  let ci = 0; // index into common (LCS)
  let pi = 0; // index into prev
  let ni = 0; // index into next

  // Map LCS chars to their positions in prev
  const lcsOldPositions: number[] = [];
  let tempPi = 0;
  let tempCi = 0;
  while (tempCi < common.length && tempPi < prev.length) {
    if (prev[tempPi].char === common[tempCi]) {
      lcsOldPositions.push(tempPi);
      tempCi++;
    }
    tempPi++;
  }

  // Map LCS chars to their positions in next
  const lcsNewPositions: number[] = [];
  let tempNi = 0;
  tempCi = 0;
  while (tempCi < common.length && tempNi < next.length) {
    if (next[tempNi].char === common[tempCi]) {
      lcsNewPositions.push(tempNi);
      tempCi++;
    }
    tempNi++;
  }

  // Add LCS characters as static or moving
  for (let k = 0; k < common.length; k++) {
    const fromX = prev[lcsOldPositions[k]].x;
    const toX = next[lcsNewPositions[k]].x;
    const state: MorphingCharState = fromX === toX ? 'static' : 'moving';

    characters.push({
      char: common[k],
      key: `${common[k]}-lcs-${k}-${counterRef.current++}`,
      state,
      fromX,
      toX,
    });
  }

  // Find exiting characters (in prev but not in LCS)
  ci = 0;
  pi = 0;
  while (pi < prev.length) {
    if (ci < common.length && pi === lcsOldPositions[ci]) {
      ci++;
    } else {
      const { char, x } = prev[pi];
      characters.push({
        char,
        key: `${char}-exit-${pi}-${counterRef.current++}`,
        state: 'exiting',
        fromX: x,
        toX: x,
      });
    }
    pi++;
  }

  // Find entering characters (in next but not in LCS)
  ci = 0;
  ni = 0;
  while (ni < next.length) {
    if (ci < common.length && ni === lcsNewPositions[ci]) {
      ci++;
    } else {
      const { char, x } = next[ni];
      characters.push({
        char,
        key: `${char}-enter-${ni}-${counterRef.current++}`,
        state: 'entering',
        fromX: x,
        toX: x,
      });
    }
    ni++;
  }

  return characters;
}

/**
 * Hook that provides text morphing animation functionality.
 *
 * Uses LCS (Longest Common Subsequence) to identify shared characters
 * between the previous and next text values, creating fluid transitions
 * where shared characters slide to their new positions while unique
 * characters fade in or out.
 */
export function useMorphing({
  value,
  animate = true,
  speed = 1,
  onCompleted,
}: UseMorphingProps): UseMorphingResult {
  const [characters, setCharacters] = useState<MorphingCharacter[]>([]);
  const [isAnimating, setIsAnimating] = useState(false);

  const prevValueRef = useRef('');
  const counterRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(false);
  // Read through a ref: as a dependency, an inline handler would restart the morph on every render
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;
  // Under reduced motion nothing morphs, so onCompleted is timed apart
  const completion = useDeferredCompletion(() => onCompletedRef.current?.());

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const completeTransition = useCallback(() => {
    timeoutRef.current = null;
    prevValueRef.current = value;

    // Remove exiting characters, keep only final state
    setCharacters((prev) =>
      prev
        .filter((c) => c.state !== 'exiting')
        .map((c) => ({
          ...c,
          state: 'static' as MorphingCharState,
          fromX: c.toX,
        }))
    );

    setIsAnimating(false);
    onCompletedRef.current?.();
  }, [value]);

  const startTransition = useCallback(() => {
    // SSR guard
    if (typeof window === 'undefined') {
      return;
    }

    // Skip animation if user prefers reduced motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      // Set final state immediately
      cleanup();
      setIsAnimating(false);
      setCharacters(staticCharacters(value, counterRef));
      prevValueRef.current = value;
      completion.schedule(1000 / (speed || 1));
      return;
    }

    cleanup();
    completion.cancel();

    const chars = buildCharacters(prevValueRef.current, value, counterRef);
    setCharacters(chars);
    setIsAnimating(true);

    const duration = 1000 / (speed || 1);
    timeoutRef.current = setTimeout(() => {
      if (mountedRef.current) {
        completeTransition();
      }
    }, duration);
  }, [value, speed, cleanup, completeTransition]);

  const start = useCallback(() => {
    startTransition();
  }, [startTransition]);

  const stop = useCallback(() => {
    cleanup();
    completion.cancel();
    setIsAnimating(false);
  }, [cleanup]);

  const reset = useCallback(() => {
    cleanup();
    completion.cancel();
    setIsAnimating(false);
    prevValueRef.current = '';

    setCharacters(staticCharacters(value, counterRef));
    prevValueRef.current = value;
  }, [cleanup, value]);

  // Track mount state
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Handle value changes
  useEffect(() => {
    if (!mountedRef.current) {
      // Initial mount: show the value without animation
      setCharacters(staticCharacters(value, counterRef));
      prevValueRef.current = value;
      mountedRef.current = true;
      return;
    }

    if (!animate) {
      completion.cancel();
    }

    // A morph still running ends on its own value: going back to the previous one restarts it
    if (value === prevValueRef.current && !timeoutRef.current) {
      return;
    }

    if (animate) {
      startTransition();
    } else {
      // No animation: jump to final state, and drop the morph still running
      cleanup();
      setIsAnimating(false);
      setCharacters(staticCharacters(value, counterRef));
      prevValueRef.current = value;
    }
  }, [value, animate, startTransition]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    characters,
    width: layOut(value).width,
    start,
    stop,
    reset,
    isAnimating,
  };
}
