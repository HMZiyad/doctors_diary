import { HttpStatus, Injectable, PipeTransform } from '@nestjs/common';
import { ERROR_CODES } from '@dental-crm/shared';
import type { ZodSchema } from 'zod';
import { AppException } from '../filters/http-exception.filter';

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Please check the highlighted fields and try again.',
        HttpStatus.BAD_REQUEST,
        details,
      );
    }
    return result.data;
  }
}
