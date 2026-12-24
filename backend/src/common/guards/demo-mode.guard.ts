import { applyDecorators, CanActivate, ForbiddenException, Injectable, UseGuards } from '@nestjs/common';

export const isDemoMode = (env: NodeJS.ProcessEnv = process.env) => env.DEMO_MODE === 'true';

/**
 * Mode demo (DEMO_MODE=true di demo online).
 * Demo dipakai banyak pengunjung dengan akun yang sama. Tanpa pembatasan, satu pengunjung bisa
 * mengganti password, mengeluarkan anggota, atau mengubah peran, sehingga demo rusak bagi yang lain.
 */
@Injectable()
export class DemoModeGuard implements CanActivate {
  canActivate(): boolean {
    if (isDemoMode()) {
      throw new ForbiddenException(
        'This is turned off in the online demo so the demo accounts keep working for everyone',
      );
    }
    return true;
  }
}

/** Pasang di endpoint yang tidak boleh dijalankan di demo online. */
export const DemoLocked = () => applyDecorators(UseGuards(DemoModeGuard));
