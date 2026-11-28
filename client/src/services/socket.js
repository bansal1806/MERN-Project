import { io } from 'socket.io-client';
import { API_BASE, apiFetch } from './api';

function socketOrigin() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (/^https?:\/\//.test(API_BASE)) return new URL(API_BASE).origin;
  return window.location.origin;
}

let socket = null;

export function getSocket() {
  if (socket) return socket;
  socket = io(socketOrigin(), {
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: (callback) => {
      apiFetch('/auth/socket-ticket')
        .then((data) => callback({ ticket: data.ticket }))
        .catch(() => callback({}));
    },
  });
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function joinThread(threadId) {
  return new Promise((resolve) => {
    connectSocket().emit('thread:join', threadId, (reply) => resolve(reply));
  });
}
