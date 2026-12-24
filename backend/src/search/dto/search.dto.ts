import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/trim.js';

export class SearchDto {
  @Trim()
  @IsString({ message: 'Type at least 2 characters' })
  @MinLength(2, { message: 'Type at least 2 characters' })
  @MaxLength(200, { message: 'A search can be at most 200 characters' })
  q: string;

  /** words = hanya kata yang sama persis, tanpa AI. */
  @IsOptional()
  @IsIn(['all', 'words'])
  mode?: 'all' | 'words';
}
