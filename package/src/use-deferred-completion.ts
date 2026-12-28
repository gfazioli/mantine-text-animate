import { useEffect, useRef, useState } from 'react';

/**
 * A completion callback that keeps an animation's timing while nothing animates, as under
 * `prefers-reduced-motion`. Calling it at once would let a handler that restarts the animation
 * loop with no pause.
 */
export function useDeferredCompletion(onComplete: () => void) {
  const [pending, setPending] = useState<{ ms: number } | null>(null);
  const pendingRef = useRef<{ ms: number } | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // The timer is armed by an effect, not by `schedule`, so it survives Strict Mode's second mount
  useEffect(() => {
    if (!pending || pendingRef.current !== pending) {
      return undefined;
    }

    const timer = setTimeout(() => {
      if (pendingRef.current === pending) {
        pendingRef.current = null;
        onCompleteRef.current();
      }
    }, pending.ms);

    return () => clearTimeout(timer);
  }, [pending]);

  const cancel = () => {
    pendingRef.current = null;
    setPending(null);
  };

  return {
    cancel,
    isPending: () => pendingRef.current !== null,
    schedule: (ms: number) => {
      // An animation that never ends (speed={0}) never completes either
      if (!Number.isFinite(ms)) {
        cancel();
        return;
      }

      pendingRef.current = { ms };
      setPending(pendingRef.current);
    },
  };
}
