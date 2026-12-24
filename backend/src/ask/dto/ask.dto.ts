import { IsIn, IsTimeZone, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/trim.js';
import type { Lang } from '../prompts.js';

export class QuestionScopeDto {
  /** Tanpa ini = semua dokumen di workspace. */
  @IsOptional()
  @IsString({ message: 'Document not found' })
  documentId?: string;
}

export class AskDto extends QuestionScopeDto {
  @Trim()
  @IsString({ message: 'Type a question first' })
  @MinLength(2, { message: 'Type a question first' })
  @MaxLength(500, { message: 'A question can be at most 500 characters' })
  text: string;
}

export class InsightsDto {
  /** Nama IANA dari browser, misalnya Asia/Jakarta. */
  @IsTimeZone({ message: 'Unknown time zone' })
  timeZone: string;
}

export class SummaryDto {
  @IsIn(['en', 'id'])
  lang: Lang;
}
