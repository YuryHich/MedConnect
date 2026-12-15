import { io } from 'socket.io-client';
import { getToken } from './api';

// Пустое значение — тот же origin: в Docker сокет проксирует Nginx, в разработке — Vite
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export function connectSocket() {
  return io(SOCKET_URL, {
    auth: { token: getToken() },
    transports: ['websocket', 'polling'],
    reconnectionDelayMax: 5000,
  });
}
