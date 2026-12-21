import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { ConsolidatedPayUseCase } from '@/modules/finance/use-cases/consolidated-pay/consolidated-pay.use-case';
import { PaymentMethodCycleEntity } from '@/modules/finance/entities/payment-method-cycle.entity';

@Controller('consolidated')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class ConsolidatedPayController {
  constructor(private readonly useCase: ConsolidatedPayUseCase) {}

  @Post(':cycleId/pay')
  async exec(
    @CurrentNotebook() notebookId: string,
    @Param('cycleId') cycleId: string,
  ): Promise<PaymentMethodCycleEntity> {
    return this.useCase.exec({ notebookId, cycleId });
  }
}
