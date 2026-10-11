import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 08 Tracking & POD (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let driverToken: string;
  let unauthorizedToken: string;
  let httpServer: any;
  let port: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    prisma = app.get<PrismaService>(PrismaService);
    
    await app.init();
    
    httpServer = app.getHttpServer();
    httpServer.listen(0);
    port = httpServer.address().port;

    // Create User
    const resU = await request(httpServer)
      .post('/v1/auth/register')
      .send({ mobile: `U${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });
    userToken = resU.body.access_token;

    // Create Unauthorized User
    const resUnauth = await request(httpServer)
      .post('/v1/auth/register')
      .send({ mobile: `U${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });
    unauthorizedToken = resUnauth.body.access_token;

    // Create Driver
    const resD = await request(httpServer)
      .post('/v1/auth/register')
      .send({ mobile: `D${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'DRIVER' });
    driverToken = resD.body.access_token;
    
    await prisma.driverProfile.updateMany({
      where: { accountId: resD.body.user.id },
      data: { isOnline: true, verificationStatus: 'APPROVED' }
    });

    const cat = await prisma.vehicleCategory.findFirst();
    await prisma.vehicle.create({
      data: { ownerId: resD.body.user.id, categoryId: cat!.id, make: 'Toyota', model: 'A', year: 2020, licensePlate: `D-P08-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, status: 'APPROVED' },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Tracking and POD Flow', () => {
    let bookingId: string;
    let clientSocket: Socket;

    it('sets up a booking with OTPs', async () => {
      // 1. Create
      const res = await request(httpServer)
        .post('/v1/shipments')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 31.6, dropoffLng: 74.4 });
      bookingId = res.body.id;

      // 2. Set OTPs manually for test
      await prisma.shipment.update({
        where: { id: bookingId },
        data: { otpPickup: '1234', otpDelivery: '5678' }
      });

      // 3. Confirm & Match
      await request(httpServer).post(`/v1/shipments/${bookingId}/quote`).set('Authorization', `Bearer ${userToken}`);
      await request(httpServer).post(`/v1/shipments/${bookingId}/confirm`).set('Authorization', `Bearer ${userToken}`);
      const offersRes = await request(httpServer).get('/v1/offers/driver').set('Authorization', `Bearer ${driverToken}`);
      const offerId = offersRes.body.find((o: any) => o.shipmentId === bookingId).id;
      await request(httpServer).post(`/v1/offers/${offerId}/driver-accept`).set('Authorization', `Bearer ${driverToken}`);
      await request(httpServer).post(`/v1/offers/${offerId}/user-accept`).set('Authorization', `Bearer ${userToken}`);
    });

    it('submits location updates via WebSockets', async () => {
      await new Promise<void>((resolve) => {
        clientSocket = io(`http://127.0.0.1:${port}`, {
          auth: { token: driverToken },
          transports: ['websocket']
        });

        clientSocket.on('connect', () => {
          // Join room
          clientSocket.emit('join_shipment', { shipmentId: bookingId });

          // Send location
          setTimeout(() => {
            clientSocket.emit('location_update', {
              shipmentId: bookingId,
              lat: 31.51,
              lng: 74.31,
              speed: 40
            });
          }, 100);
        });

        // User socket verifying receipt
        const userSocket = io(`http://127.0.0.1:${port}`, {
          auth: { token: userToken },
          transports: ['websocket']
        });

        userSocket.on('connect', () => {
          userSocket.emit('join_shipment', { shipmentId: bookingId });
        });

        userSocket.on('location_changed', (data) => {
          expect(data.lat).toBe(31.51);
          expect(data.shipmentId).toBe(bookingId);
          userSocket.disconnect();
          clientSocket.disconnect();
          resolve();
        });
      });
    });

    it('unauthorized user cannot get location via REST', async () => {
      const res = await request(httpServer)
        .get(`/v1/tracking/shipment/${bookingId}/location`)
        .set('Authorization', `Bearer ${unauthorizedToken}`);
      
      expect(res.status).toBe(403);
    });

    it('submits Proof of Pickup with OTP', async () => {
      // Missing OTP should fail
      const res1 = await request(httpServer)
        .post(`/v1/tracking/shipment/${bookingId}/pod/pickup`)
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ notes: 'Picked up' });
      
      expect(res1.status).toBe(400);
      expect(res1.body.message).toContain('Invalid OTP');

      // Valid OTP
      const res2 = await request(httpServer)
        .post(`/v1/tracking/shipment/${bookingId}/pod/pickup`)
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ otpProvided: '1234', notes: 'Picked up successfully' });
      
      expect(res2.status).toBe(201);
      expect(res2.body.otpUsed).toBe(true);

      // Duplicate POD submission
      const res3 = await request(httpServer)
        .post(`/v1/tracking/shipment/${bookingId}/pod/pickup`)
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ otpProvided: '1234' });
      
      expect(res3.status).toBe(400);
      expect(res3.body.message).toContain('already submitted');
    });

    it('submits Proof of Delivery with OTP', async () => {
      const res = await request(httpServer)
        .post(`/v1/tracking/shipment/${bookingId}/pod/delivery`)
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ otpProvided: '5678', notes: 'Delivered', signatureUrl: 'https://s3.local/sig.png' });
      
      expect(res.status).toBe(201);
      expect(res.body.signatureUrl).toBe('https://s3.local/sig.png');
    });
  });
});
