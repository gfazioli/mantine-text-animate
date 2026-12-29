import { useEffect, useMemo, useRef, useState } from 'react';
import { splitCharacters } from '../group-characters';
import { useDeferredCompletion } from '../use-deferred-completion';

/**
 * Available easing functions for the animation
 */
export type TextTickerEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';

/**
 * Character sets for random characters
 */
export type TextTickerCharacterSet =
  | 'alphanumeric'
  | 'alphabetic'
  | 'numeric'
  | 'symbols'
  | 'custom';

/**
 * Direction for revealing the target text
 */
export type TextTickerRevealDirection = 'left-to-right' | 'right-to-left' | 'center-out' | 'random';

/**
 * Initial text display options
 */
export type TextTickerInitialDisplay = 'none' | 'random' | 'target';

/**
 * Base props shared between TextTicker component and useTextTicker hook
 */
export interface TextTickerBaseProps {
  /**
   * The target text to animate to
   */
  value: string;

  /**
   * Initial text display option
   * - `none`: Display nothing until animation starts
   * - `random`: Display random characters until animation starts (the target text under reduced motion)
   * - `target`: Display the target text immediately
   * @default "random"
   */
  initialText?: TextTickerInitialDisplay;

  /**
   * Whether the animation should be active
   * @default true
   */
  animate?: boolean;

  /**
   * Character set to use for random characters
   * @default "alphanumeric"
   */
  characterSet?: TextTickerCharacterSet;

  /**
   * Custom characters to use when characterSet is `custom`
   * @default ""
   */
  customCharacters?: string;

  /**
   * Delay before starting the animation in seconds
   * @default 0
   */
  delay?: number;

  /**
   * Animation speed multiplier (higher = faster)
   * @default 1
   */
  speed?: number;

  /**
   * Easing function for the animation
   * @default "ease-out"
   */
  easing?: TextTickerEasing;

  /**
   * Speed multiplier for random character changes (higher = more frequent changes)
   * @default 1
   */
  randomChangeSpeed?: number;

  /**
   * Direction for revealing the target text
   * @default "left-to-right"
   */
  revealDirection?: TextTickerRevealDirection;

  /**
   * When set, enables "scramble" mode: each character cycles through random characters
   * for exactly this duration (in ms) before settling on the target.
   * This replaces the default probabilistic reveal with a deterministic per-character timer.
   * @example 800
   */
  scrambleDuration?: number;

  /**
   * Delay in milliseconds between each character starting its scramble animation.
   * Only used when `scrambleDuration` is set.
   * Creates a wave-like "decryption" effect from the reveal direction.
   * @default 50
   */
  staggerDelay?: number;

  /**
   * Callback function called when animation completes
   */
  onCompleted?: () => void;
}

/**
 * Hook props interface extending the base props
 */
export interface UseTextTickerProps extends TextTickerBaseProps {}

/**
 * Return value interface for the useTextTicker hook
 */
export interface UseTextTickerResult {
  /**
   * The current text being displayed
   */
  text: string;

  /**
   * Function to start the animation
   */
  start: () => void;

  /**
   * Function to stop the animation while keeping the current text
   */
  stop: () => void;

  /**
   * Function to reset the animation to the initial text
   */
  reset: () => void;

  /**
   * Whether the animation is currently running
   */
  isAnimating: boolean;
}

/**
 * Character sets for random text generation
 */
const characterSets = {
  alphanumeric: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  alphabetic: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  numeric: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?/',
};

/**
 * Easing functions for animation
 */
const easingFunctions = {
  linear: (t: number): number => t,
  'ease-in': (t: number): number => t * t,
  'ease-out': (t: number): number => 1 - (1 - t) ** 2,
  'ease-in-out': (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
};

/**
 * Fisher-Yates (Knuth) shuffle algorithm
 */
const shuffleArray = <T>(array: T[]): T[] => {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/**
 * Hook that provides text ticker animation functionality
 *
 * This hook powers the TextTicker component and can be used independently
 * for more advanced use cases.
 */
export function useTextTicker({
  value,
  initialText = 'random',
  animate = true,
  characterSet = 'alphanumeric',
  customCharacters = '',
  delay = 0,
  speed = 1,
  easing = 'ease-out',
  randomChangeSpeed = 1,
  revealDirection = 'left-to-right',
  scrambleDuration,
  staggerDelay = 50,
  onCompleted,
}: UseTextTickerProps): UseTextTickerResult {
  // State
  const [displayText, setDisplayText] = useState('');
  const [isAnimating, setIsAnimating] = useState(false);

  // Refs
  const animationFrameRef = useRef<number | null>(null);
  const delayTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const charStabilityRef = useRef<boolean[]>([]);
  const randomOrderRef = useRef<number[]>([]);
  const isFirstRenderRef = useRef(true);
  const manualStartRef = useRef(false);
  const animatePropRef = useRef(animate);
  const animationCompletedRef = useRef(false);
  const displayTextRef = useRef<string[]>([]);
  const charStartTimesRef = useRef<number[]>([]);
  const stoppedRef = useRef(false);
  const revealedRef = useRef(false);
  const prevValueRef = useRef(value);

  // Under reduced motion nothing scrambles, so onCompleted is timed apart
  const completion = useDeferredCompletion(() => onCompleted?.());

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const characters = useMemo(() => splitCharacters(value), [value]);

  // The random characters come from here
  const pool = useMemo(
    () =>
      splitCharacters(
        characterSet === 'custom'
          ? customCharacters || characterSets.alphanumeric
          : characterSets[characterSet]
      ),
    [characterSet, customCharacters]
  );

  // Generate random text
  const generateRandomText = () => {
    let result = '';
    for (let i = 0; i < characters.length; i++) {
      result += pool[Math.floor(Math.random() * pool.length)];
    }
    return result;
  };

  // Generate initial text
  const generateInitialText = () => {
    if (initialText === 'none') {
      return '';
    }
    if (initialText === 'target' || prefersReducedMotion()) {
      return value;
    }
    return generateRandomText();
  };

  // Get character index order based on reveal direction
  const getCharIndexOrder = () => {
    const indices = Array.from({ length: characters.length }, (_, i) => i);

    switch (revealDirection) {
      case 'right-to-left':
        return indices.reverse();

      case 'center-out': {
        const result: number[] = [];
        const mid = Math.floor(characters.length / 2);

        result.push(mid);

        for (let i = 1; i <= mid; i++) {
          if (mid - i >= 0) {
            result.push(mid - i);
          }
          if (mid + i < characters.length) {
            result.push(mid + i);
          }
        }

        return result;
      }

      case 'random': {
        if (randomOrderRef.current.length === characters.length) {
          return randomOrderRef.current;
        }

        const randomOrder = shuffleArray(indices);
        randomOrderRef.current = randomOrder;
        return randomOrder;
      }

      case 'left-to-right':
      default:
        return indices;
    }
  };

  // Build a map from character index to its order position (for scramble mode)
  const getOrderMap = () => {
    const order = getCharIndexOrder();
    const map = new Map<number, number>();
    order.forEach((charIndex, orderPosition) => {
      map.set(charIndex, orderPosition);
    });
    return map;
  };

  // Scramble mode animation: deterministic per-character timing
  const animateFrameScramble = (timestamp: number) => {
    if (!startTimeRef.current) {
      startTimeRef.current = timestamp;
      charStabilityRef.current = Array(characters.length).fill(false);

      // Initialize per-character start times based on stagger and reveal order
      const orderMap = getOrderMap();
      charStartTimesRef.current = Array.from(
        { length: characters.length },
        (_, i) => timestamp + (orderMap.get(i) || 0) * staggerDelay
      );
    }

    const newTextArray: string[] = [];
    let allSettled = true;

    for (let i = 0; i < characters.length; i++) {
      if (charStabilityRef.current[i]) {
        newTextArray.push(characters[i]);
        continue;
      }

      // Character hasn't started scrambling yet
      if (timestamp < charStartTimesRef.current[i]) {
        newTextArray.push(
          characters[i] === ' ' ? ' ' : pool[Math.floor(Math.random() * pool.length)]
        );
        allSettled = false;
        continue;
      }

      const charElapsed = timestamp - charStartTimesRef.current[i];

      if (charElapsed >= scrambleDuration!) {
        charStabilityRef.current[i] = true;
        newTextArray.push(characters[i]);
        continue;
      }

      // Actively scrambling — cycle through random chars
      if (characters[i] === ' ') {
        newTextArray.push(' ');
      } else {
        newTextArray.push(pool[Math.floor(Math.random() * pool.length)]);
      }
      allSettled = false;
    }

    displayTextRef.current = newTextArray;
    setDisplayText(newTextArray.join(''));

    if (allSettled) {
      showValue();
      setIsAnimating(false);
      startTimeRef.current = 0;
      onCompleted?.();
      return;
    }

    animationFrameRef.current = requestAnimationFrame(animateFrameScramble);
  };

  // Default mode animation: probabilistic easing-based reveal
  const animateFrameDefault = (timestamp: number) => {
    if (!startTimeRef.current) {
      startTimeRef.current = timestamp;
      charStabilityRef.current = Array(characters.length).fill(false);
    }

    const elapsed = timestamp - startTimeRef.current;
    const duration = 1000 / speed;
    const progress = Math.min(elapsed / duration, 1);

    const easingFunction = easingFunctions[easing] || easingFunctions['ease-out'];
    const easedProgress = easingFunction(progress);

    let allStable = true;
    const changeThreshold = 1 / randomChangeSpeed;

    // Get the character indices in the desired order
    const charOrder = getCharIndexOrder();

    // Create a new text with characters in the original order
    const newTextArray = Array(characters.length).fill('');

    for (let orderIndex = 0; orderIndex < charOrder.length; orderIndex++) {
      const i = charOrder[orderIndex];

      // Adjust the stability threshold based on the character's position in the reveal order
      const positionFactor = orderIndex / charOrder.length;
      const charStability = Math.min(1, easedProgress * 3 - positionFactor);

      if (charStabilityRef.current[i] || Math.random() < charStability) {
        charStabilityRef.current[i] = true;
        newTextArray[i] = characters[i];
      } else {
        // Change random character if it exceeds the speed threshold
        if (Math.random() < changeThreshold) {
          newTextArray[i] = pool[Math.floor(Math.random() * pool.length)];
        } else {
          // Otherwise keep the previous character from the ref (avoids stale closure)
          const currentChar =
            displayTextRef.current[i] || pool[Math.floor(Math.random() * pool.length)];
          newTextArray[i] = currentChar;
        }
        allStable = false;
      }
    }

    displayTextRef.current = newTextArray;
    setDisplayText(newTextArray.join(''));

    // Check if animation is complete
    if (progress >= 1 || allStable) {
      // Set final text
      showValue();

      // Reset animation state
      setIsAnimating(false);
      startTimeRef.current = 0;

      // Call completion callback
      if (onCompleted) {
        onCompleted();
      }

      return;
    }

    // Continue animation
    animationFrameRef.current = requestAnimationFrame(animateFrameDefault);
  };

  // Choose animation mode based on scrambleDuration
  const animateFrame = scrambleDuration != null ? animateFrameScramble : animateFrameDefault;

  const cancelTimers = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (delayTimeoutRef.current) {
      clearTimeout(delayTimeoutRef.current);
      delayTimeoutRef.current = null;
    }
  };

  const showPlaceholder = () => {
    const initial = generateInitialText();
    displayTextRef.current = splitCharacters(initial);
    setDisplayText(initial);
  };

  const showValue = () => {
    displayTextRef.current = characters;
    setDisplayText(value);
    animationCompletedRef.current = true;
    revealedRef.current = true;
  };

  // The reduced-motion reveal: the value at once, onCompleted when the animation would have ended
  const revealAtOnce = () => {
    stoppedRef.current = false;
    cancelTimers();
    startTimeRef.current = 0;
    setIsAnimating(false);
    showValue();

    const revealMs =
      scrambleDuration != null
        ? Math.max(0, characters.length - 1) * staggerDelay + scrambleDuration
        : 1000 / speed;
    completion.schedule(delay * 1000 + revealMs);
  };

  // Scramble towards the value of this render. Under reduced motion it shows at once instead
  const run = () => {
    if (prefersReducedMotion()) {
      revealAtOnce();
      return;
    }

    // Cancel any existing animation or delay
    cancelTimers();
    completion.cancel();

    // Reset animation state
    stoppedRef.current = false;
    animationCompletedRef.current = false;
    startTimeRef.current = 0;
    charStabilityRef.current = Array(characters.length).fill(false);

    // Update animation state
    setIsAnimating(true);

    // Start animation after delay
    delayTimeoutRef.current = setTimeout(() => {
      animationFrameRef.current = requestAnimationFrame(animateFrame);
    }, delay * 1000);
  };

  // Start animation
  const start = () => {
    animationCompletedRef.current = false;

    // Set the manualStartRef flag only if the animation was not started by the animate prop
    if (!animatePropRef.current) {
      manualStartRef.current = true;
    } else {
      manualStartRef.current = false;
    }

    // Don't start if already animating
    if ((isAnimating && !stoppedRef.current) || completion.isPending()) {
      return;
    }

    run();
  };

  // Stop animation but keep current text
  const stop = () => {
    // Reset manual start flag
    manualStartRef.current = false;
    // Or the animate effect would start it again as soon as isAnimating turns false
    stoppedRef.current = true;
    completion.cancel();

    cancelTimers();

    // Update animation state
    setIsAnimating(false);

    // Keep the current text (don't reset)
  };

  // Reset animation to initial state
  const reset = () => {
    // Stop the animation. With animate on it starts over; off, a start() in the same handler must run
    stop();
    stoppedRef.current = !animate;

    // Reset to initial text
    showPlaceholder();

    // Reset animation state
    startTimeRef.current = 0;
    charStabilityRef.current = Array(characters.length).fill(false);
    animationCompletedRef.current = false;
    revealedRef.current = false;
  };

  // Initialize text on mount
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;

      showPlaceholder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: adding deps would cause animation loops
  }, []);

  // Handle animate prop changes
  useEffect(() => {
    // If the animate value has changed from the last stored value
    if (animate !== animatePropRef.current) {
      animatePropRef.current = animate;

      if (animate && !isAnimating) {
        // If animate became true and animation is not running, start it
        animationCompletedRef.current = false;
        start();
      } else if (!animate && (isAnimating || completion.isPending())) {
        // If animate became false and animation is running, stop it without reset
        stop();
      }
    } else if (animate && !isAnimating && !animationCompletedRef.current && !stoppedRef.current) {
      // If animate is still true, but animation is not running and has not been completed
      // (this handles the initial case or when other props change)
      start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: adding deps would cause animation loops
  }, [isAnimating, animate]);

  // Handle value text changes
  useEffect(() => {
    // Invalidate random order cache when value length changes
    if (randomOrderRef.current.length !== characters.length) {
      randomOrderRef.current = [];
    }

    const changed = prevValueRef.current !== value;
    prevValueRef.current = value;

    // A running animation carries on to the new props, and a new value plays when animate is on
    const active = animate || manualStartRef.current;
    const running = isAnimating || completion.isPending();

    if (active && (running || (changed && animate))) {
      showPlaceholder();
      run();
    } else if (revealedRef.current) {
      // Once revealed, the text never goes back to random characters
      showValue();
    } else {
      showPlaceholder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: adding deps would cause animation loops
  }, [value, initialText, characterSet, customCharacters]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (delayTimeoutRef.current) {
        clearTimeout(delayTimeoutRef.current);
      }
    };
  }, []);

  return {
    text: displayText,
    start,
    stop,
    reset,
    isAnimating,
  };
}
