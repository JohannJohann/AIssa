import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { CommonModule } from './common/common.module';
import { DocumentsModule } from './documents/documents.module';
import { ReferentialsModule } from './referentials/referentials.module';

@Module({
  imports: [CommonModule, DocumentsModule, ReferentialsModule],
  controllers: [AppController],
  providers: [AppService, PrismaService],
  exports: [PrismaService],
})
export class AppModule {}
