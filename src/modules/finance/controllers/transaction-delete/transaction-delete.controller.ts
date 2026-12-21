import { Controller, Delete, HttpCode, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { TransactionDeleteService } from '@/modules/finance/services/transaction-delete/transaction-delete.service';

@Controller('transactions')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class TransactionDeleteController {
  constructor(private readonly service: TransactionDeleteService) {}

  @Delete(':id')
  @HttpCode(204)
  async exec(
    @CurrentNotebook() notebookId: string,
    @Param('id') id: string,
  ): Promise<void> {
    await this.service.exec({ notebookId, ids: [id] });
  }
}
