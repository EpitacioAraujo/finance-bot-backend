import { Repository } from 'typeorm';
import { BillEntity } from '@/modules/finance/entities/bill.entity';
import { TransactionEntity } from '@/modules/finance/entities/transaction.entity';
import { BillListService } from './bill-list.service';

const listWith = (lastMonth: string | null, payments: object[] = []): BillListService =>
  new BillListService(
    {
      find: () =>
        Promise.resolve([
          {
            id: 'vr',
            frequency: 'monthly',
            dueDay: 1,
            previousDueDays: [],
            predictedAmount: 600,
            createdAt: new Date('2026-10-05T12:00:00Z'),
            lastMonth,
          },
        ]),
    } as unknown as Repository<BillEntity>,
    { find: () => Promise.resolve(payments) } as unknown as Repository<TransactionEntity>,
  );

const months = async (service: BillListService): Promise<string[]> =>
  (
    await service.exec({ notebookId: 'n', from: '2026-11-01', to: '2027-02-28' })
  ).items.map((item) => item.occurrenceDate);

describe('conta encerrada', () => {
  it('sem último mês continua para sempre', async () => {
    expect(await months(listWith(null))).toHaveLength(4);
  });

  it('vale até o último mês, inclusive, e some depois', async () => {
    expect(await months(listWith('2026-12'))).toEqual(['2026-11-01', '2026-12-01']);
  });

  it('mês já pago não some mesmo depois do fim', async () => {
    const paid = { id: 't', billId: 'vr', billOccurrenceDate: '2026-12-01', amount: 600 };
    expect(await months(listWith('2026-11', [paid]))).toEqual(['2026-11-01', '2026-12-01']);
  });

  it('mês pago continua pago quando o dia muda depois', async () => {
    const paid = { id: 't', billId: 'vr', billOccurrenceDate: '2026-12-10', amount: 600 };
    const { items } = await listWith(null, [paid]).exec({
      notebookId: 'n',
      from: '2026-11-01',
      to: '2027-01-31',
    });
    expect(items.map((item) => item.paid)).toEqual([false, true, false]);
  });
});
