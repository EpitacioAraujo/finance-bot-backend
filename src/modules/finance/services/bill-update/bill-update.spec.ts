import { Repository } from 'typeorm';
import { BillEntity, BillFrequency } from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { BillUpdateService } from './bill-update.service';

const update = (
  lastMonth: string | null,
  frequency: BillFrequency = 'monthly',
): Promise<BillEntity> =>
  new BillUpdateService(
    {
      findOne: () => Promise.resolve({ id: 'vr', frequency, dueDay: 1, dueDate: '2026-12-01' }),
      save: (bill: BillEntity) => Promise.resolve(bill),
    } as unknown as Repository<BillEntity>,
    {
      findOne: () => Promise.resolve({ timezone: 'America/Sao_Paulo' }),
    } as unknown as Repository<NotebookEntity>,
  ).exec({ notebookId: 'n', id: 'vr', lastMonth });

describe('encerrar conta', () => {
  // 01/01 às 01h UTC ainda é dezembro em São Paulo.
  beforeAll(() => jest.useFakeTimers().setSystemTime(new Date('2027-01-01T01:00:00Z')));
  afterAll(() => jest.useRealTimers());

  it('aceita a partir do mês passado, e null reabre', async () => {
    expect((await update('2026-11')).lastMonth).toBe('2026-11');
    expect((await update(null)).lastMonth).toBeNull();
  });

  it('recusa mês antes do passado', async () => {
    await expect(update('2026-10')).rejects.toThrow('mês passado');
  });

  it('recusa conta única', async () => {
    await expect(update('2026-12', 'none')).rejects.toThrow('recorrente');
  });
});
