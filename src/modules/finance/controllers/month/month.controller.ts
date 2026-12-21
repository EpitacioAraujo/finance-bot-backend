import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsDateString } from 'class-validator';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import {
  MonthOutput,
  MonthUseCase,
} from '@/modules/finance/use-cases/month/month.use-case';

export class MonthQueryDto {
  @IsDateString() from!: string;
  @IsDateString() to!: string;
}

@Controller('month')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class MonthController {
  constructor(private readonly useCase: MonthUseCase) {}

  @Get()
  async exec(
    @CurrentNotebook() notebookId: string,
    @Query() query: MonthQueryDto,
  ): Promise<MonthOutput> {
    return this.useCase.exec({ notebookId, ...query });
  }
}
