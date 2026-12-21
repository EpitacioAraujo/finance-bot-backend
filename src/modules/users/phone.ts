/**
 * As formas sob as quais o mesmo telefone pode estar gravado. O WhatsApp manda
 * celular brasileiro sem o 9 (`558897761060`) e o login pode trazer em E.164 com ele
 * (`+5588997761060`): sem as duas, a mesma pessoa vira dois usuários.
 */
export const phoneVariants = (phone: string): string[] => {
  const digits = phone.replace(/\D/g, '');
  const withNine = /^55(\d{2})9(\d{8})$/.exec(digits);
  if (withNine) return [digits, `55${withNine[1]}${withNine[2]}`];
  // Só celular (começa com 6–9) ganha o 9; fixo não tem essa variação.
  const withoutNine = /^55(\d{2})([6-9]\d{7})$/.exec(digits);
  if (withoutNine) return [digits, `55${withoutNine[1]}9${withoutNine[2]}`];
  return [digits];
};
