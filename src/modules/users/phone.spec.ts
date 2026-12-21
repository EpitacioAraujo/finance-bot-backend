import { phoneVariants } from './phone';

describe('phoneVariants', () => {
  it('E.164 com o 9 casa com a forma do WhatsApp', () => {
    expect(phoneVariants('+5588997761060')).toEqual([
      '5588997761060',
      '558897761060',
    ]);
  });

  it('forma do WhatsApp casa com a forma com o 9', () => {
    expect(phoneVariants('558897761060')).toEqual([
      '558897761060',
      '5588997761060',
    ]);
  });

  it('fixo não ganha variante', () => {
    expect(phoneVariants('558832451234')).toEqual(['558832451234']);
  });

  it('fora do Brasil só limpa', () => {
    expect(phoneVariants('+1 (555) 555-0100')).toEqual(['15555550100']);
  });
});
