import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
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
  /** '2027-01'. Omitido, o plano atual. */
  @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month?: string;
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
