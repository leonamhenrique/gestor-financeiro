// ============================================================
// pagamento-na-importacao.spec.ts
// ============================================================
// Quem importa doze meses de cartão abre fatura por fatura e paga uma a
// uma. A linha "pagamento de fatura" que vem dentro do extrato passa a
// poder virar o pagamento de verdade.
//
// A regra que erra em silêncio é QUAL FATURA ELE QUITA. O pagamento aparece
// como crédito DENTRO da fatura seguinte — o que você paga em dezembro
// quita a de novembro. Apontar para a própria fatura faz o servidor recusar
// ("pagamento maior que o aberto"), e apontar para a errada paga a fatura
// errada sem ninguém ver.
//
// As funções são recortadas do próprio `web/home.html`.
// ============================================================

import { scriptDoApp, funcao } from '../../scripts/recorte';

const src = scriptDoApp();

interface Linha {
  base: { valor: number; data: string; fitid?: string };
  quitar?: string;
  pagamento?: boolean;
}

/** As funções do app, com o `imp` que a tela teria na mão. */
function recortar(imp: any) {
  const fora = [
    'function monthKey(vm){return vm.y + "-" + String(vm.m + 1).padStart(2, "0");}',
    funcao(src, 'adicionarMeses'),
    funcao(src, 'faturaQuitadaPor'),
    funcao(src, 'pagamentosDaImportacao'),
    'return { faturaQuitadaPor: faturaQuitadaPor, pagamentos: pagamentosDaImportacao };',
  ].join(String.fromCharCode(10));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function('imp', fora)(imp) as {
    faturaQuitadaPor: () => string;
    pagamentos: (l: Linha[]) => any[];
  };
}

const IMP = {
  destinoId: 'card-1',
  ehCartao: true,
  fatura: { y: 2026, m: 11 }, // dezembro/2026
  openFinance: { connectionId: 'cx1' },
};

describe('qual fatura o pagamento quita', () => {
  it('a de UM MÊS ANTES da que está sendo importada', () => {
    expect(recortar(IMP).faturaQuitadaPor()).toBe('2026-11');
  });

  /* O caso que mais quebra conta de mês: janeiro paga dezembro do ano
   * anterior. */
  it('janeiro quita dezembro do ano passado', () => {
    expect(recortar({ ...IMP, fatura: { y: 2027, m: 0 } }).faturaQuitadaPor()).toBe('2026-12');
  });

  it('sem fatura na mão, não inventa mês', () => {
    expect(recortar({ ...IMP, fatura: null }).faturaQuitadaPor()).toBe('');
  });
});

describe('o que vai para a API', () => {
  const linha = (valor: number, data: string, quitar?: string, fitid?: string): Linha => ({
    base: { valor, data, fitid },
    pagamento: true,
    ...(quitar === undefined ? {} : { quitar }),
  });

  it('só as linhas com conta escolhida viram pagamento', () => {
    const app = recortar(IMP);
    const r = app.pagamentos([
      linha(500, '2026-12-07', 'acc-1'),
      linha(300, '2026-12-07', ''), // marcada, mas sem conta
      linha(200, '2026-12-07'), // nem marcada
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].bankAccountId).toBe('acc-1');
  });

  /* O valor vai POSITIVO. A linha vem do extrato do cartão como crédito,
   * porque lá ela abate a fatura — mas do lado de cá é dinheiro saindo de
   * uma conta, e o servidor recusa pagamento que não seja positivo. */
  it('o valor vai positivo, mesmo vindo como crédito', () => {
    const r = recortar(IMP).pagamentos([linha(-845.3, '2026-12-07', 'acc-1')]);
    expect(r[0].amount).toBe(845.3);
  });

  it('leva o cartão, a fatura anterior e a data do extrato', () => {
    const r = recortar(IMP).pagamentos([linha(845.3, '2026-12-07', 'acc-1')]);
    expect(r[0]).toMatchObject({
      creditCardId: 'card-1',
      mes: '2026-11',
      paidAt: '2026-12-07',
    });
  });

  /* O id da perna do cartão é o que impede o mesmo pagamento de entrar
   * duas vezes se o extrato for importado de novo. */
  it('leva o id do provedor quando veio do Open Finance', () => {
    const r = recortar(IMP).pagamentos([linha(100, '2026-12-07', 'acc-1', 'tx-9')]);
    expect(r[0].providerTxIdCartao).toBe('tx-9');
  });

  it('e não leva id nenhum quando veio de arquivo', () => {
    const r = recortar({ ...IMP, openFinance: null }).pagamentos([
      linha(100, '2026-12-07', 'acc-1', 'tx-9'),
    ]);
    expect(r[0].providerTxIdCartao).toBeUndefined();
  });

  it('sem nenhuma linha marcada, não manda pagamento nenhum', () => {
    expect(recortar(IMP).pagamentos([linha(100, '2026-12-07')])).toEqual([]);
  });
});
