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
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ERROR_CODES,
  MAX_FILE_UPLOAD_BYTES,
  updateFileMetadataSchema,
  uploadFileMetadataSchema,
  type UpdateFileMetadataInput,
  type UploadFileMetadataInput,
} from '@dental-crm/shared';
import type { Request, Response } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { FilesService } from './files.service';

interface MultipartFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Controller('v1')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Get('patients/:patientId/files')
  @Permissions('patients:read')
  listPatientFiles(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.filesService.listPatientFiles(user.clinicId, patientId);
  }

  @Post('files/upload')
  @Permissions('patients:write')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_UPLOAD_BYTES },
    }),
  )
  uploadFile(
    @CurrentUser() user: AuthContext,
    @UploadedFile() file: MultipartFilePayload | undefined,
    @Body(new ZodValidationPipe(uploadFileMetadataSchema)) body: UploadFileMetadataInput,
    @Req() req: Request & { id?: string },
  ) {
    if (!file || !file.buffer) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Please attach a file to upload.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.filesService.uploadPatientFile({
      clinicId: user.clinicId,
      patientId: body.patientId,
      actorUserId: user.userId,
      kind: body.kind,
      filename: file.originalname,
      mime: file.mimetype,
      buffer: file.buffer,
      toothCode: body.toothCode ?? null,
      scanType: body.scanType ?? null,
      capturedDate: body.capturedDate ?? null,
      notes: body.notes ?? null,
      meta: extractRequestMetadata(req),
    });
  }

  @Patch('files/:id')
  @Permissions('patients:write')
  updateFileMetadata(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateFileMetadataSchema)) body: UpdateFileMetadataInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.filesService.updateFileMetadata(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('files/:id/content')
  @Permissions('patients:read')
  async getFileContent(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('download') download: string | undefined,
    @Req() req: Request & { id?: string },
    @Res() res: Response,
  ): Promise<void> {
    const { filename, mime, size, object } = await this.filesService.getFileContent(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );

    const disposition = download === '1' || download === 'true' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(object.contentLength ?? size));
    res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    object.stream.pipe(res);
  }

  @Delete('files/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions('patients:write')
  async deleteFile(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.filesService.deleteFile(user.clinicId, user.userId, id, extractRequestMetadata(req));
  }
}
