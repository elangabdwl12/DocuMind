import { Module } from '@nestjs/common';
import { FileLinks } from './file-links.js';
import { FileStorage } from './file-storage.js';
import { FilesController } from './files.controller.js';

@Module({ controllers: [FilesController], providers: [FileStorage, FileLinks], exports: [FileStorage, FileLinks] })
export class StorageModule {}
