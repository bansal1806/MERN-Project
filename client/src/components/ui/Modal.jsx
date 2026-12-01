import { useLayoutEffect, useRef } from 'react';

export default function Modal({ title, onClose, className = '', children }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const onCancel = (event) => {
    if (event.target !== ref.current) return;
    event.preventDefault();
    onClose();
  };

  const onClosed = (event) => {
    if (event.target === ref.current && !ref.current.open) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={onCancel}
      onClose={onClosed}
      className={`modal-dialog panel-box ${className}`}
    >
      {children}
    </dialog>
  );
}
