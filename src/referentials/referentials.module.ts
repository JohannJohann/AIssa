import { Module } from '@nestjs/common';
import { ReferentialsController } from './referentials.controller';
import { ReferentialsService } from './referentials.service';
import { RagService } from './rag.service';
import { PrismaService } from 'src/prisma.service';

@Module({
  controllers: [ReferentialsController],
  providers: [ReferentialsService, RagService, PrismaService],
  exports: [ReferentialsService, RagService],
})
export class ReferentialsModule {}
