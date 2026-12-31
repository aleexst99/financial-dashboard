import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { SessionsService } from './sessions.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = await this.usersService.findByEmail(dto.email);
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    const user = await this.usersService.create(dto.email, dto.password, dto.name);

    return this.openSession(user.id, user.email);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.password);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.openSession(user.id, user.email);
  }

  async refreshTokens(userId: string, sessionId: string | undefined, refreshToken: string) {
    const user = await this.usersService.findById(userId);
    // Tokens issued before sessions existed have no session id: the user has to sign in again.
    if (!user || !sessionId) {
      throw new UnauthorizedException('Access denied');
    }

    const tokens = this.signTokens(user.id, user.email, sessionId);
    const rotated = await this.sessionsService.rotate(sessionId, user.id, refreshToken, tokens.refresh);
    if (!rotated) {
      throw new UnauthorizedException('Access denied');
    }

    return { accessToken: tokens.accessToken, refreshToken: tokens.refresh.token };
  }

  async logout(userId: string, sessionId: string | undefined) {
    // Never delete without a session id: it would not identify which session to close.
    if (sessionId) {
      await this.sessionsService.delete(sessionId, userId);
    }
  }

  private async openSession(userId: string, email: string) {
    const sessionId = randomUUID();
    const tokens = this.signTokens(userId, email, sessionId);
    await this.sessionsService.create(sessionId, userId, tokens.refresh);

    return { accessToken: tokens.accessToken, refreshToken: tokens.refresh.token };
  }

  private signTokens(userId: string, email: string, sessionId: string) {
    const payload = { sub: userId, email, sid: sessionId };

    const token = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRES_IN'),
      // Two tokens signed in the same second would be identical without an id of their own.
      jwtid: randomUUID(),
    } as JwtSignOptions);
    const { exp } = this.jwtService.decode<{ exp: number }>(token);

    return {
      accessToken: this.jwtService.sign(payload),
      refresh: { token, expiresAt: new Date(exp * 1000) },
    };
  }
}
