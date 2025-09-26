import { Injectable, Logger } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { PrismaService } from 'src/prisma.service';
import { RagService, RAGResponse } from './rag.service';

@Injectable()
export class ReferentialsService {
  private readonly logger = new Logger(ReferentialsService.name);

  constructor(
    private prisma: PrismaService,
    private ragService: RagService,
  ) {}

  async generateReferential(query: string): Promise<RAGResponse> {
    return this.ragService.generateReferential(query);
  }

  generateReferentialStream(query: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();

    // Start the generation process asynchronously
    this.ragService
      .generateReferentialWithSSE(query, subject)
      .then(async (result) => {
        // Store the response in the referential table
        await this.updateFirstReferentialContent(result.response);

        // Send final result and close the stream
        subject.next({
          data: JSON.stringify({ type: 'complete', result }),
        } as MessageEvent);
        subject.complete();
      })
      .catch((error) => {
        subject.next({
          data: JSON.stringify({ type: 'error', error: error.message }),
        } as MessageEvent);
        subject.error(error);
      });

    return subject.asObservable();
  }

  async getFirstReferential() {
    try {
      const referential = await this.prisma.referential.findFirst();
      return referential;
    } catch (error) {
      this.logger.error('Error retrieving first referential:', error);
      throw error;
    }
  }

  async updateFirstReferentialContent(content: string) {
    try {
      // Find the first referential record
      const firstReferential = await this.prisma.referential.findFirst({
        orderBy: { id: 'asc' },
      });

      if (firstReferential) {
        // Update the existing first record
        const updated = await this.prisma.referential.update({
          where: { id: firstReferential.id },
          data: { content },
        });
        this.logger.log(
          `Updated referential record with ID ${firstReferential.id}`,
        );
        return updated;
      } else {
        // Create a new record if none exists
        const created = await this.prisma.referential.create({
          data: { content },
        });
        this.logger.log(`Created new referential record with ID ${created.id}`);
        return created;
      }
    } catch (error) {
      this.logger.error('Error updating first referential content:', error);
      throw error;
    }
  }
}
