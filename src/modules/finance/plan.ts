import { addDays, addMonths, dateAt, monthKey, parseIso } from '@/shared/date';

/**
 * Em que dia os planos viram: `{ from: '2027-02', day: 5 }` = do plano de
 * fevereiro em diante, dia 5. Em ordem de `from`. Vazio = todo dia 1º.
 */
export type TurnDays = { from: string; day: number }[];

export interface PlanWindow {
  /** '2027-01' */
  month: string;
  startDate: string;
  /** Véspera da virada. */
  endDate: string;
  /** Quando este plano acaba e o próximo começa. */
  turnDate: string;
}

const shift = (month: string, months: number): string =>
  monthKey(addMonths(`${month}-01`, months));

/** A virada que encerra o plano de `month`: cai sempre dentro do próprio mês. */
const turnDate = (turnDays: TurnDays, month: string): string => {
  const first = parseIso(`${month}-01`);
  const day = turnDays.filter((turn) => turn.from <= month).at(-1)?.day ?? 1;
  return dateAt(first.getUTCFullYear(), first.getUTCMonth(), day);
};

/** Virada dia 15: o plano de janeiro vai de 15/12 a 14/01. */
export const planWindow = (turnDays: TurnDays, month: string): PlanWindow => ({
  month,
  startDate: turnDate(turnDays, shift(month, -1)),
  endDate: addDays(turnDate(turnDays, month), -1),
  turnDate: turnDate(turnDays, month),
});

/** O plano em que um dia cai: no dia da virada já é o seguinte. */
export const planOf = (turnDays: TurnDays, date: string): string => {
  const month = monthKey(date);
  return date >= turnDate(turnDays, month) ? shift(month, 1) : month;
};
