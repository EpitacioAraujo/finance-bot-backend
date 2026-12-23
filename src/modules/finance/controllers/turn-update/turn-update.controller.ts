import { Body, Controller, Patch, UseGuards } from '@nestjs/common';
import { IsDateString, Matches } from 'class-validator';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { PlanWindow } from '@/modules/finance/plan';
import { TurnUpdateService } from '@/modules/finance/services/turn-update/turn-update.service';

export class TurnUpdateBodyDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
  /** `strict`: sem ele 30/02 passa e vira dia 2. */
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
}

@Controller('notebook')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class TurnUpdateController {
  constructor(private readonly service: TurnUpdateService) {}

  @Patch('turn')
  async exec(
    @CurrentNotebook() notebookId: string,
    @Body() body: TurnUpdateBodyDto,
  ): Promise<PlanWindow> {
    return this.service.exec({ notebookId, ...body });
  }
}
