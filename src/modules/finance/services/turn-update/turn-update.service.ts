import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { planOf, planWindow, PlanWindow } from '@/modules/finance/plan';
import { isoToday, monthKey, parseIso } from '@/shared/date';
import { NotFoundError, ValidationError } from '@/shared/errors';

/** Muda a virada do plano de `month` em diante; os anteriores não se mexem. */
@Injectable()
export class TurnUpdateService {
  constructor(
    @InjectRepository(NotebookEntity)
    private readonly notebooks: Repository<NotebookEntity>,
  ) {}

  async exec({
    notebookId,
    month,
    date,
  }: {
    notebookId: string;
    /** O plano que passa a acabar em `date`: '2027-02'. */
    month: string;
    date: string;
  }): Promise<PlanWindow> {
    const notebook = await this.notebooks.findOne({ where: { id: notebookId } });
    if (!notebook) throw new NotFoundError('Caderno não encontrado');

    const today = isoToday(notebook.timezone);
    if (month < planOf(notebook.turnDays, today)) {
      throw new ValidationError('Plano que já passou não muda');
    }
    if (monthKey(date) !== month) {
      throw new ValidationError('A virada precisa cair no mês do plano');
    }
    if (date <= today) {
      throw new ValidationError('A virada precisa ser depois de hoje');
    }

    const day = parseIso(date).getUTCDate();
    notebook.turnDays = notebook.turnDays.length
      ? [...notebook.turnDays.filter((turn) => turn.from < month), { from: month, day }]
      : // A primeira vale para trás também: antes dela ninguém escolheu dia nenhum.
        [{ from: '2000-01', day }];
    await this.notebooks.save(notebook);

    return planWindow(notebook.turnDays, month);
  }
}
