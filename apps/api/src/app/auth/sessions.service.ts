import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { LessThan, Repository } from 'typeorm';
import { SessionEntity } from './entities/session.entity';

export interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
  ) {}

  async create(id: string, userId: string, { token, expiresAt }: IssuedRefreshToken): Promise<void> {
    await this.sessions.delete({ userId, expiresAt: LessThan(new Date()) });
    await this.sessions.insert({ id, userId, refreshTokenHash: this.hash(token), expiresAt });
  }

  /**
   * Replaces the refresh token only if `currentToken` is still the valid one. The check and the
   * change are a single UPDATE, so if two requests send the same token at once only one succeeds.
   */
  async rotate(
    id: string,
    userId: string,
    currentToken: string,
    { token, expiresAt }: IssuedRefreshToken,
  ): Promise<boolean> {
    const result = await this.sessions.update(
      { id, userId, refreshTokenHash: this.hash(currentToken) },
      { refreshTokenHash: this.hash(token), expiresAt },
    );
    return result.affected === 1;
  }

  async delete(id: string, userId: string): Promise<void> {
    await this.sessions.delete({ id, userId });
  }

  /**
   * SHA-256 is enough here: a signed token cannot be guessed like a password, so a slow hash
   * adds nothing. It also gives the same result every time, which lets the UPDATE compare it.
   */
  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
