import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { UsersService } from './users.service';

@Controller('v1/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Permissions('users:manage')
  listUsers(@CurrentUser() user: AuthContext) {
    return this.usersService.listUsers(user.clinicId);
  }

  @Get('practitioners')
  listPractitioners(@CurrentUser() user: AuthContext) {
    return this.usersService.listPractitioners(user.clinicId);
  }

  @Post()
  @Permissions('users:manage')
  createUser(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.usersService.createUser(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id')
  @Permissions('users:manage')
  updateUser(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.usersService.updateUser(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions('users:manage')
  async deleteUser(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.usersService.deleteUser(user.clinicId, user.userId, id, extractRequestMetadata(req));
  }
}
