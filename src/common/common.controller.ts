import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import { CommonService } from './common.service';

@Controller('common')
export class CommonController {
  constructor(private readonly commonService: CommonService) {}

  @Post()
  async createCommon(@Body() createCommonDto: any) {
    return this.commonService.createCommon(createCommonDto);
  }

  @Get()
  async findAllCommon() {
    return this.commonService.findAllCommon();
  }

  @Get(':id')
  async findCommonById(@Param('id', ParseIntPipe) id: number) {
    return this.commonService.findCommonById(id);
  }

  @Put(':id')
  async updateCommon(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCommonDto: any,
  ) {
    return this.commonService.updateCommon(id, updateCommonDto);
  }

  @Delete(':id')
  async deleteCommon(@Param('id', ParseIntPipe) id: number) {
    return this.commonService.deleteCommon(id);
  }
}
