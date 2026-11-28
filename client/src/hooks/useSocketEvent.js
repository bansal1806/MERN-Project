import { useEffect } from 'react';
import { connectSocket } from '../services/socket';

export function useSocketEvent(event, handler, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    const socket = connectSocket();
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [event, handler, enabled]);
}
