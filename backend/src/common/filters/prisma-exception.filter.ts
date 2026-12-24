import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

/**
 * Exception filter = penangkap error.
 * Error dari Prisma (kode P2xxx) diubah menjadi respons HTTP yang jelas,
 * sehingga detail internal database tidak bocor ke pengguna.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    const map: Record<string, [number, string]> = {
      P2002: [HttpStatus.CONFLICT, 'This record already exists'],
      P2003: [HttpStatus.BAD_REQUEST, 'Related record not found'],
      P2025: [HttpStatus.NOT_FOUND, 'Record not found'],
      P2034: [HttpStatus.CONFLICT, 'Someone else is changing this record. Please try again'],
    };
    const [statusCode, message] = map[exception.code] ?? [
      HttpStatus.INTERNAL_SERVER_ERROR,
      'Something went wrong in the database',
    ];

    res.status(statusCode).json({ statusCode, message });
  }
}
