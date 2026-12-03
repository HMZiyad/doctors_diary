import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  changePasswordSchema,
  disable2faSchema,
  enable2faSchema,
  ERROR_CODES,
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  registerClinicSchema,
  resetPasswordSchema,
  verify2faSchema,
  type ChangePasswordInput,
  type Disable2faInput,
  type Enable2faInput,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterClinicInput,
  type ResetPasswordInput,
  type Verify2faInput,
} from '@dental-crm/shared';
import type { Request, Response } from 'express';
import { CurrentUser, Public } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { extractRequestMetadata, parseCookies } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { parseTtlToMs } from '../../common/security/jwt';
import { getEnv } from '../../config/env';
import { AuthService } from './auth.service';

const REFRESH_COOKIE_NAME = 'refresh_token';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerClinicSchema)) body: RegisterClinicInput,
    @Req() req: Request & { id?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(body, extractRequestMetadata(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request & { id?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, extractRequestMetadata(req));
    if (!result.requiresTwoFactor) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result;
  }

  @Public()
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  async verifyTwoFactor(
    @Body(new ZodValidationPipe(verify2faSchema)) body: Verify2faInput,
    @Req() req: Request & { id?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyTwoFactor(body, extractRequestMetadata(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: { refreshToken?: string },
    @Req() req: Request & { id?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = parseCookies(req.headers.cookie);
    const token = body.refreshToken ?? cookies[REFRESH_COOKIE_NAME];
    if (!token) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'No refresh token provided.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    try {
      const result = await this.authService.refresh(token, extractRequestMetadata(req));
      this.setRefreshCookie(res, result.refreshToken);
      return result;
    } catch (err) {
      this.clearRefreshCookie(res);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @CurrentUser() user: AuthContext,
    @Req() req: Request & { id?: string },
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.authService.logout(user, extractRequestMetadata(req));
    this.clearRefreshCookie(res);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logoutAll(
    @CurrentUser() user: AuthContext,
    @Req() req: Request & { id?: string },
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.authService.logoutAll(user, extractRequestMetadata(req));
    this.clearRefreshCookie(res);
  }

  @Get('me')
  me(@CurrentUser() user: AuthContext) {
    return this.authService.me(user);
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: AuthContext) {
    return this.authService.listSessions(user);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeSession(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.authService.revokeSession(user, id, extractRequestMetadata(req));
  }

  @Post('2fa/setup')
  setupTwoFactor(@CurrentUser() user: AuthContext) {
    return this.authService.setupTwoFactor(user);
  }

  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  enableTwoFactor(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(enable2faSchema)) body: Enable2faInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.authService.enableTwoFactor(user, body, extractRequestMetadata(req));
  }

  @Post('2fa/disable')
  @HttpCode(HttpStatus.OK)
  disableTwoFactor(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(disable2faSchema)) body: Disable2faInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.authService.disableTwoFactor(user, body, extractRequestMetadata(req));
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.authService.changePassword(user, body, extractRequestMetadata(req));
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.authService.forgotPassword(body, extractRequestMetadata(req));
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.authService.resetPassword(body, extractRequestMetadata(req));
  }

  private setRefreshCookie(res: Response, token: string): void {
    const env = getEnv();
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
      maxAge: parseTtlToMs(env.JWT_REFRESH_TTL),
    });
  }

  private clearRefreshCookie(res: Response): void {
    const env = getEnv();
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
    });
  }
}
