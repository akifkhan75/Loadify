var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { WebSocketGateway, SubscribeMessage, MessageBody, ConnectedSocket, WebSocketServer, } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { TrackingService } from './tracking.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import * as jwt from 'jsonwebtoken';
let TrackingGateway = class TrackingGateway {
    trackingService;
    prisma;
    server;
    constructor(trackingService, prisma) {
        this.trackingService = trackingService;
        this.prisma = prisma;
    }
    async handleConnection(client) {
        const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.split(' ')[1];
        if (!token) {
            client.disconnect();
            return;
        }
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret');
            client.data.user = decoded;
        }
        catch (e) {
            client.disconnect();
        }
    }
    async handleJoinRoom(data, client) {
        const user = client.data.user;
        if (!user)
            return;
        const shipment = await this.prisma.shipment.findUnique({
            where: { id: data.shipmentId },
            include: { user: true, driver: true }
        });
        if (!shipment)
            return;
        if (shipment.user.accountId !== user.sub && shipment.driver?.accountId !== user.sub) {
            return;
        }
        client.join(`shipment_${data.shipmentId}`);
    }
    async handleLocationUpdate(data, client) {
        const user = client.data.user;
        if (!user || user.role !== 'DRIVER')
            return;
        const event = await this.trackingService.saveLocation(user.sub, data.shipmentId, data);
        if (event) {
            this.server.to(`shipment_${data.shipmentId}`).emit('location_changed', event);
        }
    }
};
__decorate([
    WebSocketServer(),
    __metadata("design:type", Server)
], TrackingGateway.prototype, "server", void 0);
__decorate([
    SubscribeMessage('join_shipment'),
    __param(0, MessageBody()),
    __param(1, ConnectedSocket()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Socket]),
    __metadata("design:returntype", Promise)
], TrackingGateway.prototype, "handleJoinRoom", null);
__decorate([
    SubscribeMessage('location_update'),
    __param(0, MessageBody()),
    __param(1, ConnectedSocket()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Socket]),
    __metadata("design:returntype", Promise)
], TrackingGateway.prototype, "handleLocationUpdate", null);
TrackingGateway = __decorate([
    WebSocketGateway({
        cors: {
            origin: '*',
        },
    }),
    __metadata("design:paramtypes", [TrackingService,
        PrismaService])
], TrackingGateway);
export { TrackingGateway };
//# sourceMappingURL=tracking.gateway.js.map