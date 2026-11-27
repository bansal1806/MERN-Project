import { Server } from 'socket.io';
import { parse as parseCookie } from 'cookie';
import { clientOrigins } from '../config/env.js';
import { User } from '../models/index.js';
import { ACCESS_COOKIE, verifyAccessToken } from '../services/tokens.js';

let io = null;

export function getIo() {
  return io;
}

export function emitToUser(userId, event, payload) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToRoom(room, event, payload) {
  io?.to(room).emit(event, payload);
}

async function authenticate(socket, next) {
  try {
    const cookies = parseCookie(socket.handshake.headers.cookie ?? '');
    const token = cookies[ACCESS_COOKIE];
    if (!token) return next(new Error('UNAUTHENTICATED'));
    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub);
    if (!user || user.isBlocked || user.status === 'deleted') return next(new Error('UNAUTHENTICATED'));
    socket.data.user = user;
    next();
  } catch {
    next(new Error('UNAUTHENTICATED'));
  }
}

function reply(ack, body) {
  if (typeof ack === 'function') ack(body);
}

export function initSockets(httpServer) {
  io = new Server(httpServer, { cors: { origin: clientOrigins, credentials: true } });
  io.use(authenticate);

  io.on('connection', async (socket) => {
    const { user } = socket.data;
    socket.join(`user:${user.id}`);
    if (user.role === 'admin') socket.join('admins');

    const { canAccessThread, sendMessage } = await import('../services/chat.js');

    socket.on('thread:join', async (threadId, ack) => {
      try {
        await canAccessThread(user, threadId);
        socket.join(`thread:${threadId}`);
        reply(ack, { ok: true });
      } catch (err) {
        reply(ack, { ok: false, error: err.message });
      }
    });

    socket.on('thread:leave', (threadId) => socket.leave(`thread:${threadId}`));

    socket.on('message:send', async ({ threadId, body } = {}, ack) => {
      try {
        const message = await sendMessage(user, threadId, body);
        reply(ack, { ok: true, message });
      } catch (err) {
        reply(ack, { ok: false, error: err.message });
      }
    });
  });

  return io;
}

export async function closeSockets() {
  if (!io) return;
  await new Promise((resolve) => io.close(() => resolve()));
  io = null;
}
