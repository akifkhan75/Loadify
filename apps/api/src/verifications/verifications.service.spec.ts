import { Test, TestingModule } from '@nestjs/testing';
import { VerificationsService } from './verifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { DocumentType, VerificationStatus } from '@prisma/client';

describe('VerificationsService', () => {
  let service: VerificationsService;
  let prisma: Record<string, any>;

  beforeEach(async () => {
    prisma = {
      verificationDocument: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      auditLog: { create: vi.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: { getAllowedHosts: () => [] } },
      ],
    }).compile();

    service = module.get<VerificationsService>(VerificationsService);
  });

  // ─── submitDocument ──────────────────────────────────────────

  describe('submitDocument', () => {
    it('should accept a valid HTTPS URL', async () => {
      prisma.verificationDocument.create.mockResolvedValue({ id: 'doc-1' });

      const result = await service.submitDocument(
        'acc-1',
        DocumentType.NATIONAL_ID,
        'https://storage.example.com/docs/cnic.jpg',
      );

      expect(result).toBeDefined();
      expect(prisma.verificationDocument.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            accountId: 'acc-1',
            documentType: DocumentType.NATIONAL_ID,
            status: VerificationStatus.PENDING,
          }),
        }),
      );
    });

    it('should accept a valid data URI (base64 image)', async () => {
      prisma.verificationDocument.create.mockResolvedValue({ id: 'doc-1' });

      await expect(
        service.submitDocument('acc-1', DocumentType.NATIONAL_ID, 'data:image/png;base64,iVBOR'),
      ).resolves.toBeDefined();
    });

    it('should accept a valid storage path', async () => {
      prisma.verificationDocument.create.mockResolvedValue({ id: 'doc-1' });

      await expect(
        service.submitDocument('acc-1', DocumentType.DRIVING_LICENSE, '/uploads/docs/license.jpg'),
      ).resolves.toBeDefined();
    });

    it('should reject empty fileUrl', async () => {
      await expect(
        service.submitDocument('acc-1', DocumentType.NATIONAL_ID, ''),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject javascript: protocol URLs (SEC-07)', async () => {
      await expect(
        service.submitDocument('acc-1', DocumentType.NATIONAL_ID, 'javascript:alert(1)'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject file:// protocol URLs', async () => {
      await expect(
        service.submitDocument('acc-1', DocumentType.NATIONAL_ID, 'file:///etc/passwd'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject arbitrary string paths', async () => {
      await expect(
        service.submitDocument('acc-1', DocumentType.NATIONAL_ID, '../../../etc/passwd'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should trim whitespace from URLs before validation', async () => {
      prisma.verificationDocument.create.mockResolvedValue({ id: 'doc-1' });

      await expect(
        service.submitDocument('acc-1', DocumentType.NATIONAL_ID, '  https://example.com/doc.jpg  '),
      ).resolves.toBeDefined();
    });
  });

  // ─── getMyDocuments ──────────────────────────────────────────

  describe('getMyDocuments', () => {
    it('should return documents for the given user', async () => {
      prisma.verificationDocument.findMany.mockResolvedValue([
        { id: 'doc-1', documentType: DocumentType.NATIONAL_ID },
      ]);

      const docs = await service.getMyDocuments('acc-1');

      expect(docs).toHaveLength(1);
      expect(prisma.verificationDocument.findMany).toHaveBeenCalledWith({
        where: { accountId: 'acc-1' },
        orderBy: { uploadedAt: 'desc' },
      });
    });

    it('should return empty array if no documents', async () => {
      prisma.verificationDocument.findMany.mockResolvedValue([]);

      const docs = await service.getMyDocuments('acc-new');
      expect(docs).toHaveLength(0);
    });
  });

  // ─── reviewDocument ──────────────────────────────────────────

  describe('reviewDocument', () => {
    it('should approve a document and create audit log', async () => {
      prisma.verificationDocument.findUnique.mockResolvedValue({ id: 'doc-1' });
      prisma.verificationDocument.update.mockResolvedValue({
        id: 'doc-1',
        status: VerificationStatus.APPROVED,
      });
      prisma.auditLog.create.mockResolvedValue({});

      const result = await service.reviewDocument(
        'admin-1',
        'doc-1',
        VerificationStatus.APPROVED,
      );

      expect(result.status).toBe(VerificationStatus.APPROVED);

      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-1',
            action: 'REVIEW_DOCUMENT',
            entityId: 'doc-1',
            entityType: 'VerificationDocument',
            details: expect.objectContaining({ status: VerificationStatus.APPROVED }),
          }),
        }),
      );
    });

    it('should reject a document with reason', async () => {
      prisma.verificationDocument.findUnique.mockResolvedValue({ id: 'doc-1' });
      prisma.verificationDocument.update.mockResolvedValue({
        id: 'doc-1',
        status: VerificationStatus.REJECTED,
        rejectionReason: 'Blurry photo',
      });
      prisma.auditLog.create.mockResolvedValue({});

      const result = await service.reviewDocument(
        'admin-1',
        'doc-1',
        VerificationStatus.REJECTED,
        'Blurry photo',
      );

      expect(result.status).toBe(VerificationStatus.REJECTED);
      expect(prisma.verificationDocument.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            rejectionReason: 'Blurry photo',
          }),
        }),
      );
    });

    it('should throw NotFoundException for unknown document', async () => {
      prisma.verificationDocument.findUnique.mockResolvedValue(null);

      await expect(
        service.reviewDocument('admin-1', 'doc-X', VerificationStatus.APPROVED),
      ).rejects.toThrow(NotFoundException);
    });

    it('should record reviewedAt timestamp', async () => {
      prisma.verificationDocument.findUnique.mockResolvedValue({ id: 'doc-1' });
      prisma.verificationDocument.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...data, id: 'doc-1' }),
      );
      prisma.auditLog.create.mockResolvedValue({});

      await service.reviewDocument('admin-1', 'doc-1', VerificationStatus.APPROVED);

      const call = prisma.verificationDocument.update.mock.calls[0][0];
      expect(call.data.reviewedAt).toBeInstanceOf(Date);
      expect(call.data.reviewedById).toBe('admin-1');
    });
  });
});
