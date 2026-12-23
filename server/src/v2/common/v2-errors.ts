import {
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

export interface V2ErrorOptions {
  code: string;
  field?: string;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
  [key: string]: unknown;
}

export function throwV2Error(
  status: HttpStatus,
  message: string,
  options: V2ErrorOptions,
): never {
  throw new HttpException(
    {
      statusCode: status,
      message,
      ...options,
    },
    status,
  );
}

export function mapPgErrorToV2(
  error: unknown,
  fallbackMessage = 'Không thể xử lý dữ liệu. Vui lòng kiểm tra lại.',
): never {
  const err = error as { code?: string; message?: string; constraint?: string };
  const msg = typeof err?.message === 'string' ? err.message : '';
  if (err?.code === 'P0001' && msg) {
    throw new HttpException(
      { statusCode: HttpStatus.BAD_REQUEST, message: msg, code: 'DOMAIN_RULE_VIOLATION' },
      HttpStatus.BAD_REQUEST,
    );
  }
  if (err?.code === '23505') {
    throw new ConflictException({
      message: 'Dữ liệu này đã tồn tại trong hệ thống.',
      code: 'DUPLICATE_RECORD',
    });
  }
  if (err?.code === '23514') {
    throw new HttpException(
      {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Dữ liệu nhập chưa đúng định dạng hoặc vi phạm ràng buộc hệ thống.',
        code: 'CHECK_VIOLATION',
      },
      HttpStatus.BAD_REQUEST,
    );
  }
  throw new HttpException(
    {
      statusCode: HttpStatus.BAD_REQUEST,
      message: msg || fallbackMessage,
      code: 'DB_ERROR',
    },
    HttpStatus.BAD_REQUEST,
  );
}
