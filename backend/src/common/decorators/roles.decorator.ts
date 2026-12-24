import { SetMetadata } from '@nestjs/common';
import type { WorkspaceRole } from '../../generated/prisma/client.js';

export const ROLES_KEY = 'workspaceRoles';

/**
 * Batasi endpoint workspace untuk peran tertentu, contoh: @Roles('OWNER', 'ADMIN').
 * Hanya berlaku di route yang punya parameter :workspaceId.
 */
export const Roles = (...roles: WorkspaceRole[]) => SetMetadata(ROLES_KEY, roles);
