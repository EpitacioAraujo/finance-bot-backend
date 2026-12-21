import { Controller, Delete, HttpCode, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { BillDeleteService } from '@/modules/finance/services/bill-delete/bill-delete.service';

@Controller('bills')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class BillDeleteController {
  constructor(private readonly service: BillDeleteService) {}

  @Delete(':id')
  @HttpCode(204)
  async exec(@CurrentNotebook() notebookId: string, @Param('id') id: string): Promise<void> {
    await this.service.exec({ notebookId, id });
  }
}
