import { io, Socket } from 'socket.io-client';
import { SOCKET_URL, client } from './api.ts';

let socket: Socket | null = null;

export function getTrackingSocket(): Socket {
  if (!socket) {
    const token = client.getAuthToken();
    socket = io(SOCKET_URL, {
      transports: ['websocket'],
      autoConnect: false,
      auth: {
        token,
      },
    });
  }
  return socket;
}

export function subscribeToShipmentTracking(
  shipmentId: string,
  onLocationUpdate: (location: { lat: number; lng: number; heading?: number; speed?: number }) => void,
): () => void {
  const ws = getTrackingSocket();
  const token = client.getAuthToken();

  if (token) {
    ws.auth = { token };
  }

  if (!ws.connected) {
    ws.connect();
  }

  ws.emit('join_shipment', { shipmentId });

  const handler = (data: any) => {
    if (data) {
      onLocationUpdate({
        lat: data.lat,
        lng: data.lng,
        heading: data.heading,
        speed: data.speed,
      });
    }
  };

  ws.on('location_changed', handler);

  // Return unsubscribe cleanup function
  return () => {
    ws.off('location_changed', handler);
  };
}

export function emitDriverLocationUpdate(
  shipmentId: string,
  coords: { lat: number; lng: number; heading?: number; speed?: number },
): void {
  const ws = getTrackingSocket();
  const token = client.getAuthToken();

  if (token) {
    ws.auth = { token };
  }

  if (!ws.connected) {
    ws.connect();
  }

  ws.emit('location_update', {
    shipmentId,
    ...coords,
  });
}

export function disconnectTrackingSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
