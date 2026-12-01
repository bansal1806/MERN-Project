import { useCallback, useMemo, useRef, useState } from 'react';
import AskDialog from '../components/ui/AskDialog';
import Toasts from '../components/ui/Toasts';
import { UiContext } from './contexts';

const MAX_TOASTS = 3;

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [request, setRequest] = useState(null);
  const lastId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback((text) => {
    if (!text) return;
    lastId.current += 1;
    const next = { id: lastId.current, text };
    setToasts((list) => [...list.filter((t) => t.text !== text), next].slice(-MAX_TOASTS));
  }, []);

  const ask = useCallback((options) => new Promise((resolve) => setRequest({ ...options, resolve })), []);

  const answer = (value) => {
    request.resolve(value);
    setRequest(null);
  };

  const value = useMemo(() => ({ toast, ask }), [toast, ask]);

  return (
    <UiContext.Provider value={value}>
      {children}
      {request && <AskDialog request={request} onAnswer={answer} />}
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </UiContext.Provider>
  );
}
