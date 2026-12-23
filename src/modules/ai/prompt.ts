import { ACTIONS } from './catalog/actions';
import { stamp } from '@/shared/date';

/** A linha que o usuário tem aberta na tela enquanto fala. */
export interface Focus {
  description: string;
  /** Vencimento da conta ou data do lançamento. */
  date: string;
  amount: number;
  billId?: string;
  /** Presente quando já foi pago, recebido ou é um gasto. */
  transactionId?: string;
}

export interface PromptContext {
  today: string;
  now: Date;
  timezone: string;
  paymentMethods: { description: string; kind: string }[];
  tags: string[];
  history: { role: 'user' | 'assistant'; content: string; createdAt: Date }[];
  incoming: string[];
  focus?: Focus;
  /** Resultado das leituras da rodada anterior, quando houve. */
  queryResults?: unknown;
  /** Resultado das escritas, quando alguma falhou. */
  actionResults?: unknown;
}

export interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const rules = (context: PromptContext): string =>
  [
    'Você é o assistente financeiro de um usuário. Você NÃO executa nada:',
    'você devolve um plano em JSON e o sistema executa o que for permitido.',
    '',
    `Agora são ${stamp(context.now, context.timezone)} de ${context.today} (fuso ${context.timezone}).`,
    'Cada mensagem começa com [dd/mm hh:mm] — é quando ela foi enviada, não faz parte do texto.',
    '',
    'Responda SEMPRE com este JSON e nada mais:',
    '{ "reply": string, "queries": [{"action": string, "params": object}], "actions": [{"action": string, "params": object}] }',
    '',
    'Regras:',
    '- A mensagem chega bagunçada. Extraia o que der e ignore o resto.',
    '- "no crédito" é ruído quando a forma de pagamento já é cartão de crédito.',
    '- Faltou valor, forma de pagamento ou descrição? Devolva actions vazio e pergunte no reply. Nunca chute.',
    '- Nunca crie forma de pagamento ou tag para viabilizar uma compra. Pergunte qual usar.',
    '- Ao perguntar qual forma de pagamento, ofereça SÓ as do bloco de estado atual,',
  '  que vem na última mensagem. Nunca as de uma lista do histórico.',
    '  Nunca invente exemplo: se a lista estiver vazia, diga que não há nenhuma cadastrada',
    '  e ofereça criar uma, perguntando nome e tipo.',
    '- O usuário citou uma forma de pagamento que não está na lista? Não force a parecida:',
    '  diga que não existe e ofereça cadastrar, perguntando o tipo (e fechamento/vencimento',
    '  se for crédito). Só crie depois que ele confirmar e mandar o que falta.',
    '- Se o usuário aceitar algo que você propôs na mensagem anterior, o "isso"/"esse"',
    '  dele se refere ao que VOCÊ escreveu. Releia sua própria mensagem antes de perguntar de novo.',
    '- Use o nome da forma de pagamento e da tag, nunca um id.',
    '- id em update/delete só se ele veio de uma leitura desta conversa ou da linha aberta.',
    '- Precisa consultar antes de decidir? Devolva queries e deixe actions vazio.',
    '- Mandou actions? O reply descreve o que FOI FEITO, no passado. Nunca pergunte',
    '  "confirma?" junto com actions: quando a resposta chega o sistema já executou.',
    '  Quer confirmação antes? Devolva actions vazio e só a pergunta.',
    '- Nunca repita uma ação que já apareceu como executada no histórico.',
    '- No reply, repita o que foi gravado para o usuário perceber se entendeu errado.',
    '- "todo mês", "fixo", "recorrente" → create_bill, não create_transaction.',
    '- Conta no cartão de crédito não é dívida separada: ela compõe a fatura daquele',
    '  cartão. Então não pergunte "qual o vencimento" — o vencimento é o da fatura.',
    '  Pergunte que dia do mês a cobrança cai no cartão. Fora do crédito, aí sim',
    '  pergunte o dia de vencimento.',
    '',
    'Ações disponíveis:',
    ...Object.entries(ACTIONS).map(
      ([name, spec]) =>
        `- ${name} (${spec.kind}) — ${spec.description} params: ${JSON.stringify(spec.params)}`,
    ),
  ].join('\n');

/**
 * O que fazer depende do estado: conta pendente mora no cadastro; paga, o valor
 * e a data moram no lançamento.
 */
const openLine = ({ description, date, amount, billId, transactionId }: Focus): string =>
  [
    'O usuário está com esta linha aberta na tela agora:',
    JSON.stringify({ description, date, amount, billId, transactionId }),
    '"Esta", "essa conta" ou um pedido sem dizer de quem ("muda para 130") é sobre ela.',
    'Se ele citar outra coisa pelo nome, ignore a linha. Não precisa consultar antes.',
    ...(transactionId
      ? [
          '- Já lançada: valor e data mudam com update_transaction, e apagar é delete_transaction, com o transactionId.',
          ...(billId
            ? ['- Apagar o lançamento desfaz o pagamento. Nome, dia ou encerrar: update_bill com o billId.']
            : []),
        ]
      : [
          '- Ainda pendente: valor, nome, dia ou encerrar mudam com update_bill e o billId, e valem para todos os meses.',
          `- Pagar ou receber: pay_bill com o billId e occurrenceDate ${date}.`,
          '  "Paguei 145" com previsto de 130 é normal: registre com amount 145, sem perguntar.',
        ]),
    '- Excluir a conta de todos os meses só dá pela tela. Se pedirem, diga isso e ofereça encerrar.',
  ].join('\n');

/**
 * Formas de pagamento e tags vão **depois** do histórico, coladas na mensagem
 * nova. No system elas ficavam antes de dezenas de mensagens antigas, e o
 * modelo preferia uma enumeração que ele mesmo tinha escrito semanas atrás —
 * chegou a oferecer um cartão apagado no mesmo dia em que foi criado.
 */
const state = (context: PromptContext): string =>
  [
    'Estado atual da conta, verdade de agora. Qualquer lista que apareça no',
    'histórico acima está velha: ignore e use só esta.',
    '',
    'Formas de pagamento do usuário:',
    context.paymentMethods.length
      ? context.paymentMethods
          .map((m) => `- ${m.description} (${m.kind})`)
          .join('\n')
      : '- nenhuma cadastrada',
    '',
    'Tags do usuário:',
    context.tags.length ? context.tags.map((t) => `- ${t}`).join('\n') : '- nenhuma',
  ].join('\n');

export const buildPrompt = (context: PromptContext): PromptMessage[] => {
  const messages: PromptMessage[] = [
    { role: 'system', content: rules(context) },
    ...context.history.map((message) => ({
      role: message.role,
      content: `[${stamp(message.createdAt, context.timezone)}] ${message.content}`,
    })),
    { role: 'user', content: state(context) },
    ...(context.focus ? [{ role: 'user' as const, content: openLine(context.focus) }] : []),
    {
      role: 'user',
      content: `[${stamp(context.now, context.timezone)}] ${context.incoming.join('\n')}`,
    },
  ];

  if (context.actionResults !== undefined) {
    messages.push({
      role: 'user',
      content: [
        'O sistema executou o seu plano e este foi o resultado:',
        JSON.stringify(context.actionResults),
        '',
        'ok:true já foi gravado — não mande de novo. ok:false não foi.',
        'Responda ao usuário em linguagem natural: o que entrou, o que faltou e o que',
        'ele precisa fazer. Devolva actions e queries vazios nesta resposta.',
      ].join('\n'),
    });
    return messages;
  }

  if (context.queryResults !== undefined) {
    messages.push({
      role: 'user',
      content: `Resultado das consultas que você pediu:\n${JSON.stringify(context.queryResults)}`,
    });
  }

  return messages;
};
