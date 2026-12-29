import {
  Box,
  createVarsResolver,
  getSize,
  polymorphicFactory,
  Text,
  useProps,
  useStyles,
  type BoxProps,
  type MantineSize,
  type PolymorphicFactory,
  type StylesApiProps,
  type TextProps,
  type TextStylesNames,
  type TextVariant,
} from '@mantine/core';
import { useIsomorphicEffect, useMergedRef } from '@mantine/hooks';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gradient } from './Gradient/Gradient';
import { groupCharacters, splitCharacters } from './group-characters';
import { Highlight } from './Highlight/Highlight';
import { Morphing } from './Morphing/Morphing';
import { NumberTicker } from './NumberTicker/NumberTicker';
import { RotatingText } from './RotatingText/RotatingText';
import { Spinner } from './Spinner/Spinner';
import { SplitFlap } from './SplitFlap/SplitFlap';
import { TextTicker } from './TextTicker/TextTicker';
import { Typewriter } from './Typewriter/Typewriter';
import classes from './TextAnimate.module.css';

/**
 * Type defining how text should be split for animation
 * - text: Animate the entire text as one unit
 * - word: Animate each word separately
 * - character: Animate each character separately
 * - line: Animate each line separately (split by newlines)
 */
export type TextAnimateAnimationType = 'text' | 'word' | 'character' | 'line';

/**
 * Available animation variants
 */
export type TextAnimateAnimationVariant =
  | 'fade'
  | 'blur'
  | 'scale'
  | 'slideUp'
  | 'slideDown'
  | 'slideUpElastic'
  | 'slideDownElastic'
  | 'slideLeft'
  | 'slideRight'
  | 'slideLeftElastic'
  | 'slideRightElastic'
  | 'blurUp'
  | 'blurDown';

/**
 * Animation direction
 */
export type TextAnimateAnimationDirection =
  | 'in'
  | 'out'
  | 'loop'
  | 'static'
  | 'none'
  | false
  | undefined;

// Add a new interface for AnimateProps
interface TextAnimateAnimateProps {
  /**
   * Controls the distance for slide animations (in pixels)
   * @default 20
   */
  translateDistance?: MantineSize;

  /**
   * Controls the scale factor for scale animations
   * For scaleUp: initial scale = 1 - scaleAmount (e.g., 0.8 means start at 0.2)
   * For scaleDown: initial scale = 1 + scaleAmount (e.g., 0.8 means start at 1.8)
   * @default 0.8
   */
  scaleAmount?: number;

  /**
   * Controls the blur amount for blur animations (in pixels)
   * @default 10
   */
  blurAmount?: MantineSize;
}

/**
 * Trigger mode for TextAnimate animation
 * - `mount`: Animate on mount (default behavior)
 * - `inView`: Animate when the element enters the viewport
 * - `manual`: Do not auto-animate; control via `animate` prop only
 */
export type TextAnimateTrigger = 'mount' | 'inView' | 'manual';

/**
 * Options for the IntersectionObserver when trigger is "inView"
 */
export interface TextAnimateTriggerOptions {
  /**
   * IntersectionObserver threshold (0-1)
   * @default 0.1
   */
  threshold?: number;

  /**
   * IntersectionObserver root margin
   * @default "0px"
   */
  rootMargin?: string;
}

export type TextAnimateStylesNames = 'root' | 'segment' | TextStylesNames;

export type TextAnimateCssVariables = {
  root:
    | '--text-animate-translation-distance'
    | '--text-animate-blur-amount'
    | '--text-animate-scale-amount';
};

export type TextAnimateDirection = 'horizontal' | 'vertical';

export type TextAnimateIn = 'positive' | 'negative';

export type TextAnimateOut = TextAnimateIn;

export interface TextAnimateBaseProps {
  /**
   * The text content to animate
   */
  children: string;

  /**
   * The class name to be applied to each segment
   */
  segmentClassName?: string;

  /**
   * The delay before the animation starts (in seconds)
   * @default 0
   */
  delay?: number;

  /**
   * The duration of the animation (in seconds)
   * @default 0.3
   */
  duration?: number;

  /**
   * How to split the text for animation
   * @default "word"
   */
  by?: TextAnimateAnimationType;

  /**
   * Controls the animation direction
   * - `in`: Animate elements in (appear)
   * - `out`: Animate elements out (disappear)
   * - `static`: Do not animate
   * - `none`: Do not animate
   * @default undefined (no animation)
   */
  animate?: TextAnimateAnimationDirection;

  /**
   * The animation preset to use
   * @default "fade"
   */
  animation?: TextAnimateAnimationVariant;

  /**
   * The delay between each segment's animation (in seconds)
   * This controls the staggered timing between segments
   * @default Based on animation type (0.03-0.06)
   */
  segmentDelay?: number;

  /**
   * Animation properties to control intensity of animations
   * @default Values are chosen to match the selected animation variant.
   */
  animateProps?: TextAnimateAnimateProps;

  /**
   *  Callback function to be called when the animation starts
   * @param animate The direction of the animation
   */
  onAnimationStart?: (animate: 'in' | 'out') => void;

  /**
   * Callback function to be called when the animation ends
   * @param animate The direction of the animation
   */
  onAnimationEnd?: (animate: 'in' | 'out') => void;

  /**
   * Callback function called when all segments have completed their animation
   * @param animate The direction of the animation
   */
  onAnimationComplete?: (animate: 'in' | 'out') => void;

  /**
   * Trigger mode for animation
   * - `mount`: Animate on mount (default, preserves v2 behavior)
   * - `inView`: Animate when element enters the viewport via IntersectionObserver
   * - `manual`: Do not auto-animate; control via `animate` prop only
   * @default "mount"
   */
  trigger?: TextAnimateTrigger;

  /**
   * Options for IntersectionObserver when trigger is "inView"
   */
  triggerOptions?: TextAnimateTriggerOptions;

  /**
   * Delay in milliseconds between loop phases (in→pause→out→pause→in)
   * Only used when `animate="loop"`
   * @default 2000
   */
  loopDelay?: number;
}

export interface TextAnimateProps
  extends
    BoxProps,
    Omit<TextProps, 'classNames' | 'styles' | 'unstyled' | 'vars' | 'attributes'>,
    TextAnimateBaseProps,
    StylesApiProps<TextAnimateFactory> {}

export type TextAnimateFactory = PolymorphicFactory<{
  props: TextAnimateProps;
  defaultComponent: 'p';
  defaultRef: HTMLParagraphElement;
  stylesNames: TextAnimateStylesNames;
  vars: TextAnimateCssVariables;
  variant: TextVariant;
  staticComponents: {
    Typewriter: typeof Typewriter;
    Spinner: typeof Spinner;
    NumberTicker: typeof NumberTicker;
    TextTicker: typeof TextTicker;
    Gradient: typeof Gradient;
    Highlight: typeof Highlight;
    SplitFlap: typeof SplitFlap;
    Morphing: typeof Morphing;
    RotatingText: typeof RotatingText;
  };
}>;

const defaultProps: Partial<TextAnimateProps> = {
  delay: 0,
  duration: 0.3,
  segmentDelay: 0.05,
  by: 'word',
  animation: 'fade',
  animateProps: {
    translateDistance: '20' as MantineSize,
    scaleAmount: 2,
    blurAmount: '10' as MantineSize,
  },
};

/**
 * Default stagger timing values for different animation types (in seconds)
 * Controls the delay between animating each segment
 */
const defaultStaggerTimings: Record<TextAnimateAnimationType, number> = {
  text: 0.06,
  word: 0.05,
  character: 0.03,
  line: 0.06,
};

const containerStyles: React.CSSProperties = {
  whiteSpace: 'pre-wrap',
  position: 'relative',
  display: 'block',
  minHeight: '1em',
};

type SegmentAnimations = {
  moment: 'render' | 'commit';
  scope: Node;
  animations: Map<Element | null, Animation>;
};

// In Chromium the cost of a call grows with all the animations on the page, so the components
// that render or commit together share one
let shared: SegmentAnimations | null = null;

/** The animations on the page by element, as they are before (`render`) or after (`commit`) an edit */
function getAnimationsByElement(moment: SegmentAnimations['moment'], scope: Node) {
  if (shared?.moment === moment && shared.scope === scope) {
    return shared.animations;
  }

  const current: SegmentAnimations = { moment, scope, animations: new Map() };
  (scope as Document).getAnimations?.().forEach((animation) => {
    const effect = animation.effect as KeyframeEffect | null;
    if (effect && !effect.pseudoElement) {
      current.animations.set(effect.target, animation);
    }
  });

  shared = current;
  queueMicrotask(() => {
    if (shared === current) {
      shared = null;
    }
  });

  return current.animations;
}

/** The segments on the page, in the order of the text, each with its animation and when it began */
function getSegmentAnimations(moment: SegmentAnimations['moment'], root: Element | null) {
  if (!root) {
    return [];
  }

  const animations = getAnimationsByElement(moment, root.getRootNode());

  return Array.from(root.querySelectorAll('[data-text-animate]'), (segment) => {
    const animation = animations.get(segment);
    return { segment, animation, startTime: animation?.startTime ?? null };
  });
}

const varsResolver = createVarsResolver<TextAnimateFactory>((_, { animateProps }) => ({
  root: {
    '--text-animate-translation-distance': animateProps?.translateDistance
      ? getSize(animateProps.translateDistance, 'translate-distance')
      : '20px',
    '--text-animate-blur-amount': animateProps?.blurAmount
      ? getSize(animateProps.blurAmount, 'blur-amount')
      : '10px',
    '--text-animate-scale-amount': animateProps?.scaleAmount
      ? animateProps.scaleAmount.toString()
      : '0.8',
  },
}));

export const TextAnimate = polymorphicFactory<TextAnimateFactory>((_props) => {
  const { ref, ...restProps } = _props as typeof _props & { ref?: React.Ref<HTMLDivElement> };
  const props = useProps('TextAnimate', defaultProps, restProps);
  const {
    delay,
    duration,
    segmentClassName,
    animate,
    by,
    animation,
    segmentDelay,
    animateProps,
    onAnimationStart,
    onAnimationEnd,
    onAnimationComplete,
    trigger,
    triggerOptions,
    loopDelay,

    classNames,
    style,
    styles,
    unstyled,
    vars,
    children,
    className,

    // The element and the id belong to the root. Left in `others`, they reached every segment:
    // component="h1" rendered one heading per word or character, and an id was repeated.
    component,
    id,

    ...others
  } = props as typeof props & { component?: any; id?: string };

  // Use provided segmentDelay or default based on animation type
  const staggerTiming =
    segmentDelay !== undefined ? segmentDelay : defaultStaggerTimings[by ?? 'character'];

  // When a segment's animation starts, in seconds
  const segmentStart = (index: number) => (delay ?? 0) + index * staggerTiming;

  // The segments whose animation has ended, and the will-change lifecycle
  const completedRef = useRef(new Set<Element>());

  // Under reduced motion, whether the direction on screen has completed
  const timedCompletionRef = useRef(false);

  // The segments that an edit mounted again when their animation was already over
  const settledRef = useRef(new WeakSet<Element>());
  const [isAnimating, setIsAnimating] = useState(false);

  // Loop mode state machine
  const [loopPhase, setLoopPhase] = useState<'in' | 'out'>('in');
  const loopTimerRef = useRef<NodeJS.Timeout | null>(null);

  // IntersectionObserver for trigger="inView"
  const inViewRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (trigger !== 'inView' || !inViewRef.current || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      {
        threshold: triggerOptions?.threshold ?? 0.1,
        rootMargin: triggerOptions?.rootMargin ?? '0px',
      }
    );

    observer.observe(inViewRef.current);
    return () => observer.disconnect();
  }, [trigger, triggerOptions?.threshold, triggerOptions?.rootMargin]);

  const mergedRef = useMergedRef(ref, inViewRef);

  // Resolve effective animate value based on trigger mode and loop
  let effectiveAnimate = animate;
  if (animate === 'loop') {
    effectiveAnimate = loopPhase;
  }
  if (trigger === 'inView') {
    effectiveAnimate = inView ? (animate === 'loop' ? loopPhase : animate || 'in') : undefined;
  }

  // Detect prefers-reduced-motion (CSS disables animations, so onAnimationEnd never fires)
  const prefersReducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Start over when effective animation direction changes (includes loop phase transitions), before
  // the new segments can send an event: a very short animation is over within a frame
  const prevEffectiveRef = useRef(effectiveAnimate);
  useIsomorphicEffect(() => {
    if (effectiveAnimate !== prevEffectiveRef.current) {
      completedRef.current.clear();
      timedCompletionRef.current = false;
      prevEffectiveRef.current = effectiveAnimate;

      // Under reduced motion no animation runs: completion is timed further down
      setIsAnimating(!prefersReducedMotion);
    }
  }, [effectiveAnimate, prefersReducedMotion]);

  const getStyles = useStyles<TextAnimateFactory>({
    name: 'TextAnimate',
    props,
    classes,
    className,
    style,
    classNames,
    styles,
    unstyled,
    vars,
    varsResolver,
  });

  // Split text based on the 'by' prop — must be before early returns to keep hook order stable
  let segments: string[] = [];
  switch (by) {
    case 'word':
      segments = children.split(/(\s+)/);
      break;
    case 'character':
      segments = splitCharacters(children);
      break;
    case 'line':
      segments = children.split('\n');
      break;
    case 'text':
    default:
      segments = [children];
      break;
  }

  const scheduleNextLoopPhase = useCallback(() => {
    if (animate !== 'loop') {
      return;
    }
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
    }
    loopTimerRef.current = setTimeout(() => {
      loopTimerRef.current = null;
      setLoopPhase((prev) => (prev === 'in' ? 'out' : 'in'));
    }, loopDelay ?? 2000);
  }, [animate, loopDelay]);

  // A hidden Tabs or Accordion panel runs the cleanups and keeps the state: the pause that was
  // running starts again when the panel is shown
  useEffect(() => {
    if (loopTimerRef.current) {
      scheduleNextLoopPhase();
    }

    return () => {
      if (loopTimerRef.current) {
        clearTimeout(loopTimerRef.current);
      }
    };
  }, []);

  // Handle animation events — hooks must be called before early returns
  const handleOnAnimationStart = useCallback(
    (event: React.AnimationEvent) => {
      if (settledRef.current.has(event.currentTarget)) {
        return;
      }

      // The browser runs a finished animation again when a hidden parent is shown
      if (!completedRef.current.has(event.currentTarget)) {
        setIsAnimating(true);
      }
      onAnimationStart?.(effectiveAnimate as 'in' | 'out');
    },
    [onAnimationStart, effectiveAnimate]
  );

  const completeWhenDone = useCallback(() => {
    const completed = completedRef.current;
    if (completed.size === 0 || completed.size < segments.length) {
      return;
    }

    setIsAnimating(false);
    onAnimationComplete?.(effectiveAnimate as 'in' | 'out');

    // Loop mode: schedule next phase transition
    scheduleNextLoopPhase();
  }, [onAnimationComplete, effectiveAnimate, segments.length, scheduleNextLoopPhase]);

  const handleOnAnimationEnd = useCallback(
    (event: React.AnimationEvent) => {
      if (settledRef.current.delete(event.currentTarget)) {
        return;
      }

      onAnimationEnd?.(effectiveAnimate as 'in' | 'out');

      if (!completedRef.current.has(event.currentTarget)) {
        completedRef.current.add(event.currentTarget);
        completeWhenDone();
      }
    },
    [onAnimationEnd, effectiveAnimate, completeWhenDone]
  );

  // An edit in place that moves a word mounts its characters again. Where the text already had
  // a character, the new one goes on from the point its animation had reached: read before the
  // edit is on the page, while the segments it replaces are still there
  const phase = `${by}-${effectiveAnimate}`;
  const drawnRef = useRef({ phase, children });
  const replaced =
    by === 'character' && drawnRef.current.phase === phase && drawnRef.current.children !== children
      ? getSegmentAnimations('render', inViewRef.current)
      : [];

  useIsomorphicEffect(() => {
    drawnRef.current = { phase, children };
    completedRef.current.forEach((segment) => {
      if (!segment.isConnected) {
        completedRef.current.delete(segment);
      }
    });

    if (replaced.length === 0) {
      return;
    }

    // Every write before the first read: a read after a write has the browser work out the styles
    const resumed = getSegmentAnimations('commit', inViewRef.current).filter(
      ({ segment, animation: added }, index) => {
        const before = replaced[index];
        if (!added || !before || before.startTime === null || before.segment === segment) {
          return false;
        }
        added.startTime = before.startTime;
        return true;
      }
    );
    resumed.forEach(({ segment, animation: added }) => {
      if (added?.playState === 'finished') {
        completedRef.current.add(segment);
        settledRef.current.add(segment);
      }
    });

    // A panel shown again runs this effect again, and plays the whole text
    replaced.length = 0;
  }, [children, phase]);

  // Server-rendered text animates before React takes it over: the segments that are already over
  // send no more events
  useIsomorphicEffect(() => {
    getSegmentAnimations('commit', inViewRef.current).forEach(({ segment, animation: running }) => {
      if (running?.playState === 'finished' && !completedRef.current.has(segment)) {
        completedRef.current.add(segment);
        setIsAnimating(true);
      }
    });
  }, []);

  // No animation end follows when every segment was over at that point, or when an edit takes away
  // the only ones still animating
  useEffect(() => {
    if (isAnimating) {
      completeWhenDone();
    }
  }, [isAnimating, children]);

  // Under reduced motion the CSS animation never fires onAnimationEnd: complete after the time
  // the last segment would have taken, for the direction on screen
  const completeRef = useRef(() => {});
  completeRef.current = () => {
    timedCompletionRef.current = true;
    onAnimationComplete?.(effectiveAnimate as 'in' | 'out');
    scheduleNextLoopPhase();
  };

  useEffect(() => {
    if (!prefersReducedMotion || (effectiveAnimate !== 'in' && effectiveAnimate !== 'out')) {
      return undefined;
    }

    // A panel shown again runs this effect again
    if (timedCompletionRef.current) {
      return undefined;
    }

    const lastSegment = segmentStart(Math.max(0, segments.length - 1));
    const timer = setTimeout(() => completeRef.current(), (lastSegment + (duration ?? 0.3)) * 1000);

    return () => clearTimeout(timer);
    // Only a change of direction times a new completion: new text or timing must not repeat one
  }, [effectiveAnimate, prefersReducedMotion]);

  // If animate is "none" or false, render hidden text (preserves layout space)
  if (effectiveAnimate === 'none' || effectiveAnimate === false || effectiveAnimate === undefined) {
    return (
      <Box
        ref={mergedRef}
        component={component}
        id={id}
        {...getStyles('root')}
        style={containerStyles}
        aria-live="polite"
      >
        <Text component="span" {...others} style={{ visibility: 'hidden' }}>
          {children}
        </Text>
      </Box>
    );
  }

  // If animate is "static", render the text directly without animation
  if (effectiveAnimate === 'static') {
    return (
      <Box
        ref={mergedRef}
        component={component}
        id={id}
        {...getStyles('root')}
        style={containerStyles}
        aria-live="polite"
      >
        <Text component="span" {...others}>
          {children}
        </Text>
      </Box>
    );
  }

  const renderSegment = (
    segment: string,
    index: number,
    key: React.Key = `${by}-${effectiveAnimate}-${index}`,
    segmentClassName?: string
  ) => (
    <Text
      data-text-animate={effectiveAnimate}
      data-text-animate-animation={animation}
      data-animating={isAnimating || undefined}
      key={key}
      {...getStyles('segment', {
        className: segmentClassName,
        style: {
          ...(by === 'line' ? { display: 'block', whiteSpace: 'normal' } : {}),
          animationDelay: `${segmentStart(index)}s`,
          animationDuration: `${duration}s`,
          animationFillMode: 'forwards',
          animationDirection: effectiveAnimate === 'in' ? 'normal' : 'reverse',
        },
      })}
      component="span"
      onAnimationStart={handleOnAnimationStart}
      onAnimationEnd={handleOnAnimationEnd}
      {...others}
    >
      {segment}
    </Text>
  );

  return (
    <Box
      ref={mergedRef}
      component={component}
      id={id}
      {...getStyles('root', { style: containerStyles })}
      aria-live="polite"
    >
      {by === 'character'
        ? groupCharacters(segments).map((group) => {
            const key = `${by}-${effectiveAnimate}-${group.start}`;

            return group.word ? (
              <span key={key} className={unstyled ? undefined : classes.word}>
                {group.characters.map((character, offset) =>
                  renderSegment(character, group.start + offset, offset)
                )}
              </span>
            ) : (
              renderSegment(
                group.characters[0],
                group.start,
                key,
                unstyled ? undefined : classes.space
              )
            );
          })
        : segments.map((segment, i) => renderSegment(segment, i))}
    </Box>
  );
});

TextAnimate.classes = classes;
TextAnimate.displayName = 'TextAnimate';
TextAnimate.Typewriter = Typewriter;
TextAnimate.Spinner = Spinner;
TextAnimate.NumberTicker = NumberTicker;
TextAnimate.TextTicker = TextTicker;
TextAnimate.Gradient = Gradient;
TextAnimate.Highlight = Highlight;
TextAnimate.SplitFlap = SplitFlap;
TextAnimate.Morphing = Morphing;
TextAnimate.RotatingText = RotatingText;
