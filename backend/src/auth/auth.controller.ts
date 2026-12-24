import { Body, Controller, Get, HttpCode, Patch, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { Public } from '../common/decorators/public.decorator.js';
import { type AuthUser, CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { AUTH_COOKIE, authCookieOptions } from './auth.cookie.js';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto.js';

/** Token tidak pernah dikirim di body: hanya lewat cookie httpOnly. */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @DemoLocked()
  @RateLimit({ limit: 5, ttl: 60_000 })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const { accessToken, user } = await this.auth.register(dto);
    res.cookie(AUTH_COOKIE, accessToken, authCookieOptions());
    return { user };
  }

  @Public()
  @RateLimit({ limit: 5, ttl: 60_000, perAccount: { ipLimit: 30 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { accessToken, user } = await this.auth.login(dto);
    res.cookie(AUTH_COOKIE, accessToken, authCookieOptions());
    return { user };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    const { maxAge: _maxAge, ...options } = authCookieOptions();
    res.clearCookie(AUTH_COOKIE, options);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @RateLimit({ limit: 5, ttl: 60_000 })
  @DemoLocked()
  @Patch('password')
  @HttpCode(200)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = await this.auth.changePassword(user.id, dto);
    res.cookie(AUTH_COOKIE, token, authCookieOptions());
    return { message: 'Password changed' };
  }
}
