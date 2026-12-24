import { IsString, Matches } from 'class-validator';
import { Trim } from '../../common/trim.js';

export class ConnectAiDto {
  @Trim()
  @IsString({ message: 'This does not look like a Gemini API key' })
  @Matches(/^[\w.-]{20,200}$/, { message: 'This does not look like a Gemini API key' })
  key: string;
}
