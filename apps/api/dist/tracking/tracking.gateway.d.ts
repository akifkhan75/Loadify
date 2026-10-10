import { OnGatewayConnection } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { TrackingService } from './tracking.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
export declare class TrackingGateway implements OnGatewayConnection {
    private readonly trackingService;
    private readonly prisma;
    server: Server;
    constructor(trackingService: TrackingService, prisma: PrismaService);
    handleConnection(client: Socket): Promise<void>;
    handleJoinRoom(data: {
        shipmentId: string;
    }, client: Socket): Promise<void>;
    handleLocationUpdate(data: {
        shipmentId: string;
        lat: number;
        lng: number;
        heading?: number;
        speed?: number;
    }, client: Socket): Promise<void>;
}
