import { planOf, planWindow } from './plan';

const day15 = [{ from: '2000-01', day: 15 }];

describe('plano do mês', () => {
  it('vai de uma virada até a véspera da outra', () => {
    expect(planWindow(day15, '2027-01')).toEqual({
      month: '2027-01',
      startDate: '2026-12-15',
      endDate: '2027-01-14',
      turnDate: '2027-01-15',
    });
  });

  it('o dia da virada já é do plano seguinte', () => {
    expect(planOf(day15, '2027-01-14')).toBe('2027-01');
    expect(planOf(day15, '2027-01-15')).toBe('2027-02');
  });

  it('sem configurar, vira no dia 1º', () => {
    expect(planOf([], '2026-12-23')).toBe('2027-01');
    expect(planWindow([], '2027-01').endDate).toBe('2026-12-31');
  });

  it('trocar o dia não mexe no passado nem deixa buraco', () => {
    const changed = [...day15, { from: '2027-02', day: 5 }];
    expect(planWindow(changed, '2027-01')).toEqual(planWindow(day15, '2027-01'));
    expect(planWindow(changed, '2027-02')).toMatchObject({
      startDate: '2027-01-15',
      endDate: '2027-02-04',
    });
  });

  it('dia 31 cabe em fevereiro', () => {
    expect(planWindow([{ from: '2000-01', day: 31 }], '2027-02').turnDate).toBe('2027-02-28');
  });
});
