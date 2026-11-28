import { useCallback, useEffect, useState } from 'react';

export function useResource(loader, initialData = null) {
  const [state, setState] = useState({
    data: initialData,
    error: null,
    loading: true,
  });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    loader().then(
      (data) => active && setState({ data, error: null, loading: false }),
      (error) => active && setState((prev) => ({ ...prev, error, loading: false })),
    );
    return () => {
      active = false;
    };
  }, [loader, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback((updater) => {
    setState((prev) => ({
      ...prev,
      data: typeof updater === 'function' ? updater(prev.data) : updater,
    }));
  }, []);

  return { ...state, reload, setData };
}
