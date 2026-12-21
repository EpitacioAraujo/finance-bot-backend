import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { TransactionUpdateUseCase } from '@/modules/finance/use-cases/transaction-update/transaction-update.use-case';
import { TransactionView } from '@/modules/finance/services/transaction-list/transaction-list.service';

export class TransactionUpdateBodyDto {
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsNumber() @Min(0.01) amount?: number;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsString() paymentMethodId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) @ArrayMaxSize(10) tagIds?: string[];
  @IsOptional() @IsString() notes?: string;
}

@Controller('transactions')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class TransactionUpdateController {
  constructor(private readonly useCase: TransactionUpdateUseCase) {}

  @Patch(':id')
  async exec(
    @CurrentNotebook() notebookId: string,
    @Param('id') id: string,
    @Body() body: TransactionUpdateBodyDto,
  ): Promise<TransactionView> {
    return this.useCase.exec({ notebookId, id, ...body });
  }
}
