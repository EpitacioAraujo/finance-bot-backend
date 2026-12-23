import { Repository } from 'typeorm';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { TurnDays } from '@/modules/finance/plan';
import { TurnUpdateService } from './turn-update.service';

const day15: TurnDays = [{ from: '2000-01', day: 15 }];

const update = async (month: string, date: string, turnDays = day15): Promise<TurnDays> => {
  const notebook = { timezone: 'America/Sao_Paulo', turnDays } as NotebookEntity;
  await new TurnUpdateService({
    findOne: () => Promise.resolve(notebook),
    save: () => Promise.resolve(notebook),
  } as unknown as Repository<NotebookEntity>).exec({ notebookId: 'n', month, date });
  return notebook.turnDays;
};

beforeAll(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-23T12:00:00Z')));
afterAll(() => jest.useRealTimers());

describe('mudar a virada', () => {
  it('vale do plano em diante e apaga a mudança que vinha depois', async () => {
    const turnDays = [...day15, { from: '2027-03', day: 20 }];
    expect(await update('2027-02', '2027-02-05', turnDays)).toEqual([
      ...day15,
      { from: '2027-02', day: 5 },
    ]);
  });

  it('a primeira vale para os planos passados também', async () => {
    expect(await update('2027-01', '2027-01-15', [])).toEqual(day15);
  });

  it('recusa plano passado, data de outro mês e data que já chegou', async () => {
    await expect(update('2026-12', '2026-12-28')).rejects.toThrow('já passou');
    await expect(update('2027-01', '2027-02-05')).rejects.toThrow('mês do plano');
    jest.setSystemTime(new Date('2027-01-10T12:00:00Z'));
    await expect(update('2027-01', '2027-01-10')).rejects.toThrow('depois de hoje');
  });
});
