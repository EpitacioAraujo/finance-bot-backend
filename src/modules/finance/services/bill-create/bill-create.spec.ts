import { Repository } from 'typeorm';
import { BillEntity } from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { PaymentMethodEntity } from '@/modules/finance/entities/payment-method.entity';
import { TransactionType } from '@/modules/finance/entities/transaction.entity';
import { BillCreateService } from './bill-create.service';

const firstDate = async (method: object, month?: string): Promise<string | null> => {
  const bill = await new BillCreateService(
    {
      create: (row: BillEntity) => row,
      save: (row: BillEntity) => Promise.resolve(row),
    } as unknown as Repository<BillEntity>,
    {
      findOne: () =>
        Promise.resolve({
          timezone: 'America/Sao_Paulo',
          turnDays: [{ from: '2000-01', day: 15 }],
        }),
    } as unknown as Repository<NotebookEntity>,
    { findOne: () => Promise.resolve(method) } as unknown as Repository<PaymentMethodEntity>,
  ).exec({
    notebookId: 'n',
    description: 'vivo',
    type: TransactionType.Expense,
    predictedAmount: 40,
    frequency: 'monthly',
    dueDay: 15,
    paymentMethodId: 'm',
    month,
  });
  return bill.firstDate;
};

const pix = { kind: 'pix', closingDay: null, dueDay: null };

beforeAll(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-23T12:00:00Z')));
afterAll(() => jest.useRealTimers());

describe('de quando a conta nova vale', () => {
  it('começa no plano atual, não no mês do calendário', async () => {
    expect(await firstDate(pix)).toBe('2027-01-01');
  });

  it('no cartão, começa com a fatura que vence no plano', async () => {
    const card = { kind: 'credit', closingDay: 7, dueDay: 15 };
    expect(await firstDate(card)).toBe('2026-12-07');
    expect(await firstDate({ ...card, closingDay: 15, dueDay: 10 })).toBe('2026-11-15');
  });

  it('aceita plano futuro e recusa o que já passou', async () => {
    expect(await firstDate(pix, '2027-03')).toBe('2027-03-01');
    await expect(firstDate(pix, '2026-12')).rejects.toThrow('já passou');
  });
});
