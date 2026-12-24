import { Injectable, NotFoundException, PipeTransform } from '@nestjs/common';

/** Token undangan selalu 43 karakter base64url. Format lain langsung ditolak tanpa query database. */
@Injectable()
export class InviteTokenPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(value)) throw new NotFoundException('This invite link is not valid');
    return value;
  }
}
