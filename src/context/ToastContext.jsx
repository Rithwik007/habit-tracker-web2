import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const dismiss = useCallback((id) => setToasts(list => list.filter(t => t.id !== id)), []);

  /** action: { label, run } adds a button, such as Undo */
  const addToast = useCallback((message, type = 'success', action = null) => {
    const id = ++nextId.current;
    setToasts(list => [...list.filter(t => t.message !== message).slice(-2), { id, message, type, action }]);
    setTimeout(() => dismiss(id), action || type === 'error' ? 6000 : 3000);
  }, [dismiss]);

  useEffect(() => {
    const onFailed = (e) => addToast(e.detail.message, 'error');
    window.addEventListener('hm:sync-failed', onFailed);
    return () => window.removeEventListener('hm:sync-failed', onFailed);
  }, [addToast]);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.type}`} onClick={() => dismiss(t.id)}>
            {t.type === 'error' ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
            <span>{t.message}</span>
            {t.action && <button type="button" className="toast-action" onClick={() => { t.action.run(); dismiss(t.id); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
