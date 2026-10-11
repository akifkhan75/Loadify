var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
let AuthService = class AuthService {
    prisma;
    jwtService;
    constructor(prisma, jwtService) {
        this.prisma = prisma;
        this.jwtService = jwtService;
    }
    async register(dto) {
        if (dto.role === 'ADMIN') {
            throw new ConflictException('Cannot register as ADMIN');
        }
        const existingUser = await this.prisma.account.findUnique({
            where: { mobile: dto.mobile },
        });
        if (existingUser)
            throw new ConflictException('Mobile number already in use');
        const hashedPassword = await argon2.hash(dto.password);
        const user = await this.prisma.account.create({
            data: {
                mobile: dto.mobile,
                password: hashedPassword,
                role: dto.role || 'USER',
                firstName: dto.firstName,
                lastName: dto.lastName,
            },
        });
        if (user.role === 'USER') {
            await this.prisma.userProfile.create({ data: { accountId: user.id } });
        }
        else if (user.role === 'DRIVER') {
            await this.prisma.driverProfile.create({ data: { accountId: user.id } });
        }
        return this.generateToken(user);
    }
    async login(dto) {
        const user = await this.prisma.account.findUnique({
            where: { mobile: dto.mobile },
        });
        if (!user)
            throw new UnauthorizedException('Invalid credentials');
        const isPasswordValid = await argon2.verify(user.password, dto.password);
        if (!isPasswordValid)
            throw new UnauthorizedException('Invalid credentials');
        return this.generateToken(user);
    }
    async logout(refreshToken) {
        await this.prisma.session.update({
            where: { refreshToken },
            data: { isRevoked: true },
        });
    }
    async refreshToken(refreshToken) {
        if (!refreshToken) {
            throw new UnauthorizedException('Refresh token is required');
        }
        const session = await this.prisma.session.findUnique({
            where: { refreshToken },
            include: { account: true },
        });
        if (!session) {
            throw new UnauthorizedException('Invalid or expired refresh token');
        }
        if (session.isRevoked) {
            await this.prisma.session.updateMany({
                where: { accountId: session.accountId },
                data: { isRevoked: true },
            });
            throw new UnauthorizedException('Refresh token reuse detected; all sessions revoked');
        }
        if (session.expiresAt < new Date()) {
            throw new UnauthorizedException('Invalid or expired refresh token');
        }
        await this.prisma.session.update({
            where: { id: session.id },
            data: { isRevoked: true },
        });
        return this.generateToken(session.account);
    }
    async generateToken(user) {
        const payload = { sub: user.id, mobile: user.mobile, role: user.role };
        const accessToken = this.jwtService.sign(payload);
        const refreshToken = crypto.randomBytes(40).toString('hex');
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);
        await this.prisma.session.create({
            data: {
                accountId: user.id,
                refreshToken,
                expiresAt,
            },
        });
        return {
            access_token: accessToken,
            refresh_token: refreshToken,
            user: {
                id: user.id,
                mobile: user.mobile,
                role: user.role,
                firstName: user.firstName,
                lastName: user.lastName,
            },
        };
    }
};
AuthService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        JwtService])
], AuthService);
export { AuthService };
//# sourceMappingURL=auth.service.js.map