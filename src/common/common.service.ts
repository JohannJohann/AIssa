import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { Common, Prisma } from '@prisma/client';

@Injectable()
export class CommonService {
  constructor(private prisma: PrismaService) {}

  async createCommon(data: Prisma.CommonCreateInput): Promise<Common> {
    return this.prisma.common.create({
      data,
    });
  }

  async findAllCommon(): Promise<Common[]> {
    return this.prisma.common.findMany();
  }

  async findCommonById(id: number): Promise<Common | null> {
    return this.prisma.common.findUnique({
      where: { id },
    });
  }

  async updateCommon(
    id: number,
    data: Prisma.CommonUpdateInput,
  ): Promise<Common> {
    return this.prisma.common.update({
      where: { id },
      data,
    });
  }

  async deleteCommon(id: number): Promise<Common> {
    return this.prisma.common.delete({
      where: { id },
    });
  }

  // Helper method to work with SellingModelReference JSON field
  async updateSellingModelReference(
    id: number,
    sellingModelReference: any,
  ): Promise<Common> {
    return this.prisma.common.update({
      where: { id },
      data: {
        SellingModelReference: sellingModelReference,
      },
    });
  }
}
