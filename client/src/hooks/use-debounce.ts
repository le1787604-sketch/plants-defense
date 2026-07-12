import { useRef, useEffect, useState, useCallback } from "react";

/**
 * Debounce a value — useful for search inputs.
 * Returns the debounced value after `delay` ms of no changes.
 */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

/**
 * Throttle a callback — useful for scroll/resize handlers.
 * Ensures the callback is called at most once every `delay` ms.
 */
export function useThrottle<T extends (...args: any[]) => any>(
  callback: T,
  delay = 200,
): T {
  const lastCall = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  const throttled = useCallback(
    (...args: any[]) => {
      const now = Date.now();
      const remaining = delay - (now - lastCall.current);

      if (remaining <= 0) {
        lastCall.current = now;
        callback(...args);
      } else if (!timeoutRef.current) {
        timeoutRef.current = setTimeout(() => {
          lastCall.current = Date.now();
          timeoutRef.current = undefined;
          callback(...args);
        }, remaining);
      }
    },
    [callback, delay],
  ) as T;

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return throttled;
}
