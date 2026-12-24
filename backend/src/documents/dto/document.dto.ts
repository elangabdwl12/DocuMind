import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../common/trim.js';
import { MAX_FILE_BYTES } from '../limits.js';

/** Izin unggah: ukuran diperiksa di sini, lalu dicocokkan lagi saat berkasnya tiba. */
export class CreateDocumentDto {
  @Trim()
  @IsString({ message: 'Name is required' })
  @MinLength(1, { message: 'Name is required' })
  @MaxLength(120, { message: 'Name must be at most 120 characters' })
  name: string;

  @IsInt({ message: 'File size is required' })
  @Min(1, { message: 'This file is empty' })
  @Max(MAX_FILE_BYTES, { message: 'A PDF can be at most 10 MB' })
  sizeBytes: number;

  @IsOptional()
  @IsString({ message: 'Folder not found' })
  folderId?: string | null;
}

/** Kolom yang tidak dikirim tidak diubah. */
export class UpdateDocumentDto {
  // Bukan @IsOptional(): null harus ditolak karena kolom name wajib terisi.
  @ValidateIf((dto: UpdateDocumentDto) => dto.name !== undefined)
  @Trim()
  @IsString({ message: 'Name is required' })
  @MinLength(1, { message: 'Name is required' })
  @MaxLength(120, { message: 'Name must be at most 120 characters' })
  name?: string;

  /** null = keluarkan dari folder. */
  @IsOptional()
  @IsString({ message: 'Folder not found' })
  folderId?: string | null;

  @ValidateIf((dto: UpdateDocumentDto) => dto.tags !== undefined)
  @IsArray({ message: 'Labels must be a list' })
  @ArrayMaxSize(8, { message: 'A document can have at most 8 labels' })
  @IsString({ each: true, message: 'Labels must be text' })
  @MaxLength(24, { each: true, message: 'Labels must be at most 24 characters' })
  tags?: string[];
}
