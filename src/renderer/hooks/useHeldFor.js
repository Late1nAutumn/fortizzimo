import { useEffect, useState } from 'react';

// True once `active` has stayed true for `ms`; false as soon as it ends. Keeps short waits from flickering.
export function useHeldFor(active, ms) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!active) {
      setHeld(false);
      return undefined;
    }
    const timer = setTimeout(() => setHeld(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return held && active;
}
