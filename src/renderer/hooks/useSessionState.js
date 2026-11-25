import { useCallback, useState } from 'react';

// useState whose value survives the view unmounting (navigation) for the rest of the session.
const values = new Map();

export function useSessionState(key, initial) {
  const [value, setValue] = useState(() => (values.has(key) ? values.get(key) : initial));
  const set = useCallback(
    (v) => {
      values.set(key, v);
      setValue(v);
    },
    [key],
  );
  return [value, set];
}
