import {
  Body,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import { IsDateString, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUserEntity, AuthGuard } from '@/modules/users/auth.guard';
import { UserEntity } from '@/modules/users/entities/user.entity';
import {
  CurrentNotebook,
  CurrentNotebookGuard,
} from '@/modules/finance/current-notebook';
import {
  ChatSendOutput,
  ChatSendUseCase,
} from '@/modules/ai/use-cases/chat-send/chat-send.use-case';
import { ValidationError } from '@/shared/errors';

/** Um minuto de opus dá ~150KB; o mp4 que o iPhone grava é bem mais pesado. */
const MAX_BYTES = 10 * 1024 * 1024;

/** A linha aberta na tela, em campos soltos do multipart. Vêm todos ou nenhum. */
export class ChatSendBodyDto {
  @IsOptional() @IsString() @MaxLength(200) description?: string;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @Type(() => Number) @IsNumber() amount?: number;
  @IsOptional() @IsString() billId?: string;
  @IsOptional() @IsString() transactionId?: string;
}

@Controller('chat')
@UseGuards(AuthGuard, CurrentNotebookGuard)
export class ChatSendController {
  constructor(private readonly useCase: ChatSendUseCase) {}

  @Post()
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: MAX_BYTES } }))
  async exec(
    @CurrentUserEntity() user: UserEntity,
    @CurrentNotebook() notebookId: string,
    @Body() { description, date, amount, billId, transactionId }: ChatSendBodyDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ChatSendOutput> {
    if (!file) throw new ValidationError('Nenhum áudio recebido');
    // O navegador manda webm/opus; o Safari manda mp4. Qualquer outra coisa
    // não veio do gravador e não tem por que chegar aqui.
    if (!file.mimetype.startsWith('audio/')) {
      throw new ValidationError(`Formato não suportado: ${file.mimetype}`);
    }

    return this.useCase.exec({
      user,
      notebookId,
      audio: file.buffer,
      focus:
        description && date && amount !== undefined
          ? { description, date, amount, billId, transactionId }
          : undefined,
    });
  }
}
