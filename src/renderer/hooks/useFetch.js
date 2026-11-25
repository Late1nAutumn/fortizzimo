import { useEffect, useState } from 'react';
import { invoke } from '../api/fz.js';

// Fetch via IPC and refetch when deps change. Returns {data, error, loading, current};
// current is true once data belongs to the present deps (data is kept while refetching).
export function useFetch(channel, payload, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true, key: null });
  const key = JSON.stringify(deps);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    invoke(channel, payload)
      .then((data) => live && setState({ data, error: null, loading: false, key }))
      .catch((error) => live && setState({ data: null, error, loading: false, key }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { ...state, current: state.key === key };
}
