import { useState, useCallback, useEffect, useRef } from 'react';

export function useApi(apiFunction, { immediate = false, params = null } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(immediate);
  const [error, setError] = useState(null);
  const abortControllerRef = useRef(null);

  const execute = useCallback(
    async (executeParams = null) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const result = await apiFunction(executeParams || params);
        if (!controller.signal.aborted) {
          setData(result);
          setLoading(false);
        }
        return result;
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'An error occurred');
          setLoading(false);
        }
        throw err;
      }
    },
    [apiFunction, params]
  );

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (immediate) {
      execute();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [immediate, execute]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return { data, loading, error, execute, reset, setData };
}

export function useLazyApi(apiFunction) {
  return useApi(apiFunction, { immediate: false });
}
