import {
  Controller,
  Post,
  Get,
  Body,
  BadRequestException,
  Res,
  Sse,
} from '@nestjs/common';
import { Response } from 'express';
import { Observable } from 'rxjs';
import { ReferentialsService } from './referentials.service';

const DEFAULT_GENERATION_QUERY = '';

@Controller('referentials')
export class ReferentialsController {
  constructor(private readonly referentialsService: ReferentialsService) {}

  @Post('generate')
  async generateResponse(@Body() body: { prompt: string; maxTokens?: number }) {
    const { maxTokens = 1000 } = body;
    let { prompt } = body;

    if (!prompt || prompt.trim().length === 0) {
      prompt = DEFAULT_GENERATION_QUERY;
      // throw new BadRequestException('Query is required');
    }

    try {
      const result = await this.referentialsService.generateReferential(prompt);

      // Store the response in the referential table
      await this.referentialsService.updateFirstReferentialContent(
        result.response,
      );

      return result;
    } catch (error) {
      throw new BadRequestException(
        `Error generating response: ${error.message}`,
      );
    }
  }

  @Post('generate-stream')
  @Sse()
  generateResponseStream(
    @Body() body: { prompt: string; maxTokens?: number },
  ): Observable<MessageEvent> {
    const { maxTokens = 1000 } = body;
    let { prompt } = body;

    if (!prompt || prompt.trim().length === 0) {
      prompt = DEFAULT_GENERATION_QUERY;
    }

    return this.referentialsService.generateReferentialStream(prompt);
  }

  @Get()
  async getReferential() {
    try {
      return await this.referentialsService.getFirstReferential();
    } catch (error) {
      throw new BadRequestException(
        `Error retrieving referential: ${error.message}`,
      );
    }
  }
}
