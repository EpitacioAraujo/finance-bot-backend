import { Repository } from 'typeorm';
import { BillEntity, BillFrequency } from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { BillUpdateInput, BillUpdateService } from './bill-update.service';

const updateWith = (
  fields: Partial<BillUpdateInput>,
  frequency: BillFrequency = 'monthly',
  previousDueDays: BillEntity['previousDueDays'] = [],
): Promise<BillEntity> =>
  new BillUpdateService(
    {
      findOne: () =>
        Promise.resolve({
          id: 'vr',
          frequency,
          dueDay: 1,
          dueDate: '2026-12-01',
          previousDueDays,
        }),
      save: (bill: BillEntity) => Promise.resolve(bill),
    } as unknown as Repository<BillEntity>,
    {
      findOne: () => Promise.resolve({ timezone: 'America/Sao_Paulo' }),
    } as unknown as Repository<NotebookEntity>,
  ).exec({ notebookId: 'n', id: 'vr', ...fields });

const update = (lastMonth: string | null, frequency?: BillFrequency): Promise<BillEntity> =>
  updateWith({ lastMonth }, frequency);

// 01/01 às 01h UTC ainda é dezembro em São Paulo.
beforeAll(() => jest.useFakeTimers().setSystemTime(new Date('2027-01-01T01:00:00Z')));
afterAll(() => jest.useRealTimers());

describe('encerrar conta', () => {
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

describe('trocar o dia', () => {
  it('guarda o dia antigo até o mês anterior', async () => {
    const bill = await updateWith({ dueDay: 15, dueDayFrom: '2027-01' });
    expect(bill.dueDay).toBe(15);
    expect(bill.previousDueDays).toEqual([{ until: '2026-12', day: 1 }]);
  });

  it('trocar de novo no mesmo mês não perde o dia original', async () => {
    const previous = [{ until: '2026-12', day: 10 }];
    const bill = await updateWith({ dueDay: 20, dueDayFrom: '2027-01' }, 'monthly', previous);
    expect(bill.previousDueDays).toEqual(previous);
  });

  it('trocar a partir de antes vale também sobre uma troca futura', async () => {
    const previous = [{ until: '2027-05', day: 10 }];
    const bill = await updateWith({ dueDay: 20, dueDayFrom: '2027-01' }, 'monthly', previous);
    expect(bill.previousDueDays).toEqual([{ until: '2026-12', day: 10 }]);
  });

  it('recusa mês passado e conta que não é mensal', async () => {
    await expect(updateWith({ dueDay: 5, dueDayFrom: '2026-11' })).rejects.toThrow('mês passado');
    await expect(updateWith({ dueDay: 5, dueDayFrom: '2026-12' }, 'yearly')).rejects.toThrow(
      'mensal',
    );
  });
});

it('recusa descrição em branco', async () => {
  await expect(updateWith({ description: '  ' })).rejects.toThrow('descrição');
});
