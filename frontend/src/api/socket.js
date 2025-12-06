import { io } from 'socket.io-client';

// Base HTTP URL for Socket.IO (the client will negotiate and upgrade automatically)
const HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL 
  || `${window.location.protocol}//${window.location.hostname}:4000`;

export const socket = io(HTTP_URL, {
  // Allow default transports (polling -> websocket upgrade) for broader compatibility
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
});
