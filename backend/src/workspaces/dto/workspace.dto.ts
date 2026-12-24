import { Transform } from 'class-transformer';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { WorkspaceRole } from '../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class WorkspaceNameDto {
  @Transform(trim)
  @IsString({ message: 'Workspace name is required' })
  @MinLength(2, { message: 'Workspace name must be at least 2 characters' })
  @MaxLength(60, { message: 'Workspace name must be at most 60 characters' })
  name!: string;
}

export class UpdateMemberRoleDto {
  @IsIn(Object.values(WorkspaceRole), { message: 'Role must be OWNER, ADMIN, or MEMBER' })
  role!: WorkspaceRole;
}
