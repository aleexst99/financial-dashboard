import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { SessionsService } from './sessions.service';

describe('AuthService', () => {
  let service: AuthService;
  const mockUsersService = {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
  };
  const mockSessionsService = {
    create: jest.fn(),
    rotate: jest.fn(),
    delete: jest.fn(),
  };
  const mockConfigService = {
    get: jest.fn().mockReturnValue('7d'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: SessionsService, useValue: mockSessionsService },
        { provide: JwtService, useValue: new JwtService({ secret: 'test-secret' }) },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('throws the same generic error whether the user does not exist or the password is wrong', async () => {
    mockUsersService.findByEmail.mockResolvedValue(null);

    await expect(
      service.login({ email: 'ghost@test.com', password: 'anything' }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      service.login({ email: 'ghost@test.com', password: 'anything' }),
    ).rejects.toThrow('Invalid credentials');
  });

  it('rejects a login with the wrong password for an existing user', async () => {
    const hashedPassword = await bcrypt.hash('correctPassword', 10);
    mockUsersService.findByEmail.mockResolvedValue({
      id: '1',
      email: 'test@test.com',
      password: hashedPassword,
    });

    await expect(
      service.login({ email: 'test@test.com', password: 'wrongPassword' }),
    ).rejects.toThrow('Invalid credentials');
  });

  describe('sessions', () => {
    const user = { id: 'user-1', email: 'test@test.com' };

    beforeEach(async () => {
      const password = await bcrypt.hash('password123', 4);
      mockUsersService.findByEmail.mockResolvedValue({ ...user, password });
      mockUsersService.findById.mockResolvedValue(user);
    });

    it('opens a different session on each login', async () => {
      const dto = { email: user.email, password: 'password123' };
      await service.login(dto);
      await service.login(dto);

      const [first, second] = mockSessionsService.create.mock.calls.map(([id]) => id);
      expect(first).not.toBe(second);
    });

    it('rotates the token of the same session', async () => {
      mockSessionsService.rotate.mockResolvedValue(true);

      const tokens = await service.refreshTokens(user.id, 'session-1', 'old-token');

      expect(mockSessionsService.rotate).toHaveBeenCalledWith(
        'session-1',
        user.id,
        'old-token',
        { token: tokens.refreshToken, expiresAt: expect.any(Date) },
      );
      expect(new JwtService().decode(tokens.refreshToken)).toMatchObject({ sid: 'session-1' });
    });

    it('issues a different token even within the same second', async () => {
      mockSessionsService.rotate.mockResolvedValue(true);

      const first = await service.refreshTokens(user.id, 'session-1', 'token');
      const second = await service.refreshTokens(user.id, 'session-1', 'token');

      expect(first.refreshToken).not.toBe(second.refreshToken);
    });

    it('rejects a token that is no longer valid', async () => {
      mockSessionsService.rotate.mockResolvedValue(false);

      await expect(service.refreshTokens(user.id, 'session-1', 'used')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects tokens issued before sessions existed', async () => {
      await expect(service.refreshTokens(user.id, undefined, 'legacy')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockSessionsService.rotate).not.toHaveBeenCalled();
    });

    it('closes only the current session on logout', async () => {
      await service.logout(user.id, 'session-1');
      expect(mockSessionsService.delete).toHaveBeenCalledWith('session-1', user.id);
    });

    it('deletes nothing on logout without a session id', async () => {
      await service.logout(user.id, undefined);
      expect(mockSessionsService.delete).not.toHaveBeenCalled();
    });
  });
});
