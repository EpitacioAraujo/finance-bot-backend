import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { AuthGuard } from '@/modules/users/auth.guard';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import { BillCreateService } from '@/modules/finance/services/bill-create/bill-create.service';
import {
  BILL_FREQUENCIES,
  BillEntity,
  BillFrequency,
} from '@/modules/finance/entities/bill.entity';
import { TransactionType } from '@/modules/finance/entities/transaction.entity';

export class BillCreateBodyDto {
  @IsString() description!: string;
  @IsEnum(TransactionType) type!: TransactionType;
  @IsNumber() @Min(0.01) predictedAmount!: number;
  @IsIn(BILL_FREQUENCIES) frequency!: BillFrequency;
  @IsString() paymentMethodId!: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsInt() @Min(1) @Max(31) dueDay?: number;
  @IsOptional() @IsString() tagId?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  /** '2027-01': o plano em que começa. */
  @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month?: string;
}

@Controller('bills')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class BillCreateController {
  constructor(private readonly service: BillCreateService) {}

  @Post()
  @HttpCode(201)
  async exec(
    @CurrentNotebook() notebookId: string,
    @Body() body: BillCreateBodyDto,
  ): Promise<BillEntity> {
    return this.service.exec({ notebookId, ...body });
  }
}
