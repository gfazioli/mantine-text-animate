import { useCallback, useEffect, useRef, useState } from 'react';
import { splitCharacters } from '../group-characters';
import { useDeferredCompletion } from '../use-deferred-completion';

export interface TypewriterBaseProps {
  /**
   * The text or array of texts to display in typewriter effect
   */
  value: string | string[];

  /**
   * Controls if the animation is running (`true`) or reset (false)
   * @default true
   */
  animate?: boolean;

  /**
   * Whether to display text in multiple lines
   * @default false
   */
  multiline?: boolean;

  /**
   * Animation speed multiplier (higher = faster)
   * @default 1
   */
  speed?: number;

  /**
   * The delay between text changes in milliseconds (when using multiple texts)
   * @default 2000
   */
  delay?: number;

  /**
   * Whether to loop through the texts
   * @default true
   */
  loop?: boolean;

  /**
   * Callback function to be called when the typing animation ends
   */
  onTypeEnd?: () => void;

  /**
   * Callback function to be called when the typing animation is looped
   * and the animation is about to start again
   */
  onTypeLoop?: () => void;

  /**
   * Callback function called for each character typed
   * @param char The character that was typed: an emoji is one, whatever its `length`
   * @param index The position in the current text where the character starts
   */
  onCharType?: (char: string, index: number) => void;

  /**
   * Map of character indices to custom pause durations (in milliseconds)
   * The typing will pause for the specified duration at the given character index,
   * the one `indexOf` returns
   * @example { 5: 1000, 10: 500 } — pause 1s after char 5, 500ms after char 10
   */
  pauseAt?: Record<number, number>;

  /**
   * Whether to play a mechanical keyboard click sound on each character typed
   * Uses Web Audio API to synthesize sounds. Requires user gesture to start AudioContext.
   * Respects `prefers-reduced-motion`.
   * @default false
   */
  withSound?: boolean;

  /**
   * Volume of the typing sound (0 to 1)
   * @default 0.3
   */
  soundVolume?: number;
}

export interface UseTypewriterResult {
  /**
   * The current text being displayed
   * If multiline is true, this will be an array of strings
   */
  text: string | string[];

  /**
   * Whether the typewriter is currently typing
   */
  isTyping: boolean;

  /**
   * Start the typewriter animation
   */
  start: () => void;

  /**
   * Stop the typewriter animation
   */
  stop: () => void;

  /**
   * Reset the typewriter to its initial state
   */
  reset: () => void;
}

/**
 * A hook that creates a typewriter effect
 */
export function useTypewriter(options: TypewriterBaseProps): UseTypewriterResult {
  const {
    value,
    animate = true,
    multiline = false,
    speed: _speed = 1,
    delay = 2000,
    loop = true,
    onTypeEnd,
    onTypeLoop,
    onCharType,
    pauseAt,
    withSound = false,
    soundVolume = 0.3,
  } = options;

  const speed = Math.max(0.1, _speed);

  // Convert single text to array if needed
  const textArray = Array.isArray(value) ? value : [value];

  // State for the current text being displayed
  const [displayText, setDisplayText] = useState('');

  // State for completed lines (used in multiline mode)
  const [completedLines, setCompletedLines] = useState<string[]>([]);

  // State for the current text index in the array
  const [currentTextIndex, setCurrentTextIndex] = useState(0);

  // States for controlling the animation
  const [isTyping, setIsTyping] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isActive, setIsActive] = useState(animate);

  // Ref for timeout to clean up on unmount
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Previous animate value for comparison
  const prevAnimateRef = useRef(animate);

  // Track reduced motion preference
  const prefersReducedMotionRef = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  // Web Audio API for typing sound
  const audioContextRef = useRef<AudioContext | null>(null);

  const playClick = useCallback(
    (isDeleting = false) => {
      if (!withSound || prefersReducedMotionRef.current) {
        return;
      }
      if (typeof AudioContext === 'undefined') {
        return;
      }

      try {
        // Lazy-init AudioContext (requires user gesture)
        if (!audioContextRef.current) {
          audioContextRef.current = new AudioContext();
        }

        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.connect(gain);
        gain.connect(ctx.destination);

        // Randomize frequency per keystroke for a natural mechanical keyboard feel
        const baseFreq = isDeleting ? 400 : 800;
        const freqVariation = (Math.random() - 0.5) * 200; // ±100Hz
        oscillator.frequency.value = baseFreq + freqVariation;
        oscillator.type = 'square';

        // Randomize volume slightly for natural variation; skip playback if volume is 0
        const baseVol = Math.max(0, Math.min(1, soundVolume));
        if (baseVol <= 0) {
          return;
        }
        const volVariation = (Math.random() - 0.5) * 0.15; // ±7.5%
        const vol = Math.max(0.001, Math.min(1, baseVol + volVariation));

        // Randomize duration slightly (12-18ms)
        const duration = 0.012 + Math.random() * 0.006;

        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + duration);
      } catch {
        // AudioContext may fail without user gesture or in restricted environments
      }
    },
    [withSound, soundVolume]
  );

  // Current full text being typed
  const currentFullText = textArray[currentTextIndex];

  // Clear timeout and AudioContext on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, []);

  // Under reduced motion nothing is typed, so onTypeEnd is timed apart
  const completion = useDeferredCompletion(() => onTypeEnd?.());

  // How long one pass over the texts takes to type, in ms
  const typingMs = () =>
    textArray.reduce((total, line, lineIndex) => {
      const characters = splitCharacters(line);
      let typed = 0;
      let index = 0;
      for (const char of characters) {
        typed += pauseAt?.[index] ?? 30 / speed;
        index += char.length;
      }
      if (multiline) {
        return total + typed + delay;
      }
      const isLast = lineIndex === textArray.length - 1;
      return total + typed + (isLast ? 0 : delay + (characters.length * 15) / speed);
    }, 0);

  const showAll = () => {
    if (multiline) {
      setCompletedLines(textArray);
      setDisplayText('');
    } else {
      setDisplayText(textArray[textArray.length - 1]);
    }
    setIsTyping(false);
    setIsActive(false);
  };

  // What start() and reset() do under reduced motion, read through a ref to see the latest props
  const revealRef = useRef(() => {});
  revealRef.current = () => {
    showAll();
    completion.schedule(typingMs());
  };

  // Reduced motion: every new text shows whole, restarting a completion still waited for
  const textKey = textArray.join('\n');
  useEffect(() => {
    if (!prefersReducedMotionRef.current || !animate) {
      return;
    }
    showAll();
    if (completion.isPending()) {
      completion.schedule(typingMs());
    }
  }, [textKey, multiline, animate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!prefersReducedMotionRef.current) {
      return;
    }
    if (animate) {
      completion.schedule(typingMs());
    } else {
      completion.cancel();
    }
  }, [animate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle changes to the animate prop
  useEffect(() => {
    // If animate changed from false to true
    if (!prevAnimateRef.current && animate) {
      setIsActive(true);
    }

    // If animate changed from true to false
    if (prevAnimateRef.current && !animate) {
      // Cancel any pending timeout before resetting
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      // Reset the animation
      setIsActive(false);
      setDisplayText('');
      setCompletedLines([]);
      setCurrentTextIndex(0);
      setIsTyping(true);
      setIsDeleting(false);
    }

    // Update the ref
    prevAnimateRef.current = animate;
  }, [animate]);

  // Reset function
  const reset = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setDisplayText('');
    setCompletedLines([]);
    setCurrentTextIndex(0);
    setIsTyping(true);
    setIsDeleting(false);
    completion.cancel();
    if (prefersReducedMotionRef.current && prevAnimateRef.current) {
      revealRef.current();
    }
  }, []);

  // Start function
  const start = useCallback(() => {
    if (prefersReducedMotionRef.current) {
      revealRef.current();
      return;
    }
    setIsActive(true);
  }, []);

  // Stop function
  const stop = useCallback(() => {
    completion.cancel();
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsActive(false);
  }, []);

  // Main animation effect
  useEffect(() => {
    if (textArray.length === 0 || !isActive || prefersReducedMotionRef.current) {
      return;
    }

    // If we're typing
    if (isTyping && !isDeleting) {
      if (displayText.length < currentFullText.length) {
        // Type the next character
        const nextIndex = displayText.length;
        const nextChar = splitCharacters(currentFullText.slice(nextIndex))[0];
        const baseDelay = pauseAt?.[nextIndex] ?? 30 / speed;
        // When sound is active, add natural typing jitter (±30% variation + occasional micro-pauses)
        const jitter = withSound
          ? baseDelay * (0.7 + Math.random() * 0.6) + (Math.random() < 0.08 ? baseDelay * 1.5 : 0)
          : baseDelay;
        timeoutRef.current = setTimeout(() => {
          onCharType?.(nextChar, nextIndex);
          setDisplayText(currentFullText.slice(0, nextIndex + nextChar.length));
          playClick(false);
        }, jitter);
      } else {
        // Finished typing
        setIsTyping(false);

        // Check if we should continue to the next text
        const isLastText = currentTextIndex === textArray.length - 1;

        if (multiline) {
          timeoutRef.current = setTimeout(() => {
            // Add the completed line to the array of completed lines
            setCompletedLines((prev) => [...prev, displayText]);
            // Reset the current text for the next line
            setDisplayText('');

            if (isLastText && loop) {
              // If we are at the last line and loop is true, start over
              setCompletedLines([]);
              setCurrentTextIndex(0);
              onTypeLoop?.();
            } else if (!isLastText) {
              // Go to the next line
              setCurrentTextIndex((prev) => prev + 1);
            }

            // Continue typing if we are not on the last line or if loop is true
            if (!isLastText || loop) {
              setIsTyping(true);
            } else {
              onTypeEnd?.();
            }
          }, delay);
        } else {
          // Original behavior without multiline
          if ((!isLastText || loop) && !multiline) {
            timeoutRef.current = setTimeout(() => {
              setIsDeleting(true);
              setIsTyping(true);
            }, delay);
          }

          if (isLastText && loop) {
            onTypeLoop?.();
          }

          if (isLastText && !loop) {
            onTypeEnd?.();
          }
        }
      }
    }

    // If we're deleting (only in non-multiline mode)
    if (isTyping && isDeleting) {
      if (displayText.length > 0) {
        // Delete a character
        const deleteBaseDelay = 15 / speed;
        const deleteJitter = withSound
          ? deleteBaseDelay * (0.7 + Math.random() * 0.6)
          : deleteBaseDelay;
        timeoutRef.current = setTimeout(() => {
          setDisplayText(splitCharacters(displayText).slice(0, -1).join(''));
          playClick(true);
        }, deleteJitter); // Deleting is faster than typing
      } else {
        // Finished deleting
        setIsDeleting(false);

        // Move to the next text, respecting the loop prop
        if (currentTextIndex === textArray.length - 1 && !loop) {
          // If we're at the last text and loop is false, go back to the first text
          // but don't start typing (this effectively stops the animation)
          setCurrentTextIndex(0);
        } else {
          // Otherwise, move to the next text normally
          setCurrentTextIndex((prev) => (prev + 1) % textArray.length);
        }
      }
    }
  }, [
    displayText,
    isActive,
    isTyping,
    isDeleting,
    currentFullText,
    multiline,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: adding deps would cause animation loops
    textArray,
    currentTextIndex,
    speed,
    delay,
    loop,
    onTypeEnd,
    onTypeLoop,
    onCharType,
    pauseAt,
    playClick,
    withSound,
  ]);

  // Return the appropriate text format based on multiline
  const outputText = multiline ? [...completedLines, displayText] : displayText;

  return {
    text: outputText,
    isTyping: isTyping && isActive,
    start,
    stop,
    reset,
  };
}
