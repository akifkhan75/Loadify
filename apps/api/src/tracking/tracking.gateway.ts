import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { TrackingService, LIVE_TRACKING_STATUSES } from './tracking.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import * as jwt from 'jsonwebtoken';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ALLOWED_ORIGINS
      ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
      : ['http://localhost:3000', 'http://localhost:3001'],
  },
})
export class TrackingGateway implements OnGatewayConnection, OnGatewayInit {
  private readonly logger = new Logger(TrackingGateway.name);

  @WebSocketServer()
  server!: Server;

  async afterInit(server: Server) {
    // Wire socket.io Redis adapter for multi-instance WS fan-out
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      try {
        const { createAdapter } = await import('@socket.io/redis-adapter');
        const ioredisModule = await import('ioredis');
        const IORedis = ioredisModule.default ?? ioredisModule;
        const pubClient = new (IORedis as any)(redisUrl);
        const subClient = pubClient.duplicate();
        server.adapter(createAdapter(pubClient, subClient));
        this.logger.log('WebSocket gateway using Redis adapter for multi-instance fan-out');
      } catch (err) {
        this.logger.warn(`Redis adapter init failed, single-instance mode: ${(err as Error).message}`);
      }
    }
  }

  constructor(
    private readonly trackingService: TrackingService,
    private readonly prisma: PrismaService
  ) {}

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.split(' ')[1];
    if (!token) {
      client.disconnect();
      return;
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      client.disconnect();
      return;
    }

    try {
      const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as any;
      client.data.user = decoded;
    } catch (e) {
      client.disconnect();
    }
  }

  @SubscribeMessage('join_shipment')
  async handleJoinRoom(
    @MessageBody() data: { shipmentId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const user = client.data.user;
    if (!user) return;

    // Verify authorization
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: data.shipmentId },
      include: { user: true, driver: true }
    });

    if (!shipment) return;
    if (shipment.user.accountId !== user.sub && shipment.driver?.accountId !== user.sub) {
      return; // Unauthorized viewer
    }
    if (!LIVE_TRACKING_STATUSES.includes(shipment.status)) return; // outside operational window

    client.join(`shipment_${data.shipmentId}`);
  }

  @SubscribeMessage('location_update')
  async handleLocationUpdate(
    @MessageBody() data: { shipmentId: string; lat: number; lng: number; heading?: number; speed?: number },
    @ConnectedSocket() client: Socket,
  ) {
    const user = client.data.user;
    if (!user || user.role !== 'DRIVER') return;

    // Save location event
    const event = await this.trackingService.saveLocation(user.sub, data.shipmentId, data);

    if (event) {
      // Broadcast to users in the room
      this.server.to(`shipment_${data.shipmentId}`).emit('location_changed', event);
    }
  }
}
