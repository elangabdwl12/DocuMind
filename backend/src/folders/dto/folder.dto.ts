import { IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/trim.js';

export class FolderNameDto {
  @Trim()
  @IsString({ message: 'Folder name is required' })
  @MinLength(1, { message: 'Folder name is required' })
  @MaxLength(40, { message: 'Folder name must be at most 40 characters' })
  name!: string;
}
