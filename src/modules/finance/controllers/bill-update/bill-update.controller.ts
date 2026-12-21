import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { BillUpdateService } from '@/modules/finance/services/bill-update/bill-update.service';
import {
  BILL_FREQUENCIES,
  BillEntity,
  BillFrequency,
} from '@/modules/finance/entities/bill.entity';

export class BillUpdateBodyDto {
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsNumber() @Min(0.01) predictedAmount?: number;
  @IsOptional() @IsIn(BILL_FREQUENCIES) frequency?: BillFrequency;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsInt() @Min(1) @Max(31) dueDay?: number;
  @IsOptional() @IsString() paymentMethodId?: string;
  @IsOptional() @IsString() tagId?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

@Controller('bills')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class BillUpdateController {
  constructor(private readonly service: BillUpdateService) {}

  @Patch(':id')
  async exec(
    @CurrentNotebook() notebookId: string,
    @Param('id') id: string,
    @Body() body: BillUpdateBodyDto,
  ): Promise<BillEntity> {
    return this.service.exec({ notebookId, id, ...body });
  }
}
