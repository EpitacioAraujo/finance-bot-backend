import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsDateString, IsString } from 'class-validator';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { ConsolidatedPayUseCase } from '@/modules/finance/use-cases/consolidated-pay/consolidated-pay.use-case';
import { PaymentMethodCycleEntity } from '@/modules/finance/entities/payment-method-cycle.entity';

export class ConsolidatedPayBodyDto {
  @IsString() paymentMethodId!: string;
  /** Um dia dentro da janela da fatura. */
  @IsDateString() date!: string;
}

@Controller('consolidated')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class ConsolidatedPayController {
  constructor(private readonly useCase: ConsolidatedPayUseCase) {}

  @Post('pay')
  async exec(
    @CurrentNotebook() notebookId: string,
    @Body() body: ConsolidatedPayBodyDto,
  ): Promise<PaymentMethodCycleEntity> {
    return this.useCase.exec({ notebookId, ...body });
  }
}
