import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFiles,
  BadRequestException,
  Body,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post()
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      fileFilter: (req, file, callback) => {
        const allowedMimeTypes = [
          'application/pdf',
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/m4a',
          'audio/mp4',
          'audio/webm',
          'audio/ogg',
        ];

        if (!allowedMimeTypes.includes(file.mimetype)) {
          return callback(
            new BadRequestException('Only PDF and audio files are allowed'),
            false,
          );
        }
        callback(null, true);
      },
      limits: {
        fileSize: 25 * 1024 * 1024, // 25MB limit for audio files
      },
    }),
  )
  async uploadDocuments(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() body: { relevance?: string },
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('No files uploaded');
    }

    try {
      const results = await this.documentsService.processDocuments(
        files,
        body.relevance,
      );
      return {
        message: 'Documents processed',
        results,
        totalFiles: files.length,
        successfulFiles: results.filter((r) => r.status === 'success').length,
        failedFiles: results.filter((r) => r.status === 'failed').length,
      };
    } catch (error) {
      throw new BadRequestException(
        `Error processing documents: ${error.message}`,
      );
    }
  }
}
