import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class AppService {
  constructor(private prisma: PrismaService) {}

  getHello(): string {
    return 'Hello World! Prisma ORM has been integrated with NestJS.';
  }

  async getStats() {
    try {
      const commonCount = await this.prisma.common.count();

      return {
        message: 'Database statistics',
        stats: {
          common: commonCount,
        },
      };
    } catch (error) {
      return {
        message: 'Database not yet migrated or connected',
        error: 'Please run database migrations first - ' + error.message,
      };
    }
  }
}
