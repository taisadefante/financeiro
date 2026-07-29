export type TipoLancamento =
  | "receita"
  | "despesa"
  | "cartao"
  | "poupanca";

export type FormaPagamento =
  | "conta_corrente"
  | "cartao"
  | "dinheiro"
  | "pix"
  | "boleto";

export type TipoMovimentacao =
  | "entrada"
  | "saida"
  | "compra_cartao"
  | "pagamento_fatura"
  | "transferencia"
  | "poupanca"
  | "estorno";

export type OrigemLancamento =
  | "manual"
  | "lancamento_rapido"
  | "cartao"
  | "fatura"
  | "transferencia"
  | "poupanca";

export type Categoria = {
  id: string;
  nome: string;
  tipo: "receita" | "despesa" | "ambos";
  icone?: string;
  cor?: string;
  userId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type ContaCorrente = {
  id: string;
  nome: string;
  banco?: string;
  saldoInicial: number;
  tipo?: "corrente" | "poupanca" | "carteira" | "investimento";
  cor?: string;
  ativa?: boolean;
  userId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type Cartao = {
  id: string;
  nome: string;
  banco?: string;
  limite: number;
  fechamento: number;
  vencimento: number;
  contaPagamentoId?: string;
  ativo?: boolean;
  cor?: string;
  userId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type Lancamento = {
  id: string;
  descricao: string;
  valor: number;
  tipo: TipoLancamento;
  categoriaId: string;
  categoriaNome: string;
  data: string;
  mes: string;

  dataCompra?: string;
  dataVencimento?: string;
  dataPagamento?: string;
  mesCompetencia?: string;
  mesPagamento?: string;

  formaPagamento?: FormaPagamento;
  formaPagamentoId?: string;
  formaPagamentoNome?: string;

  contaId?: string;
  contaNome?: string;
  cartaoId?: string;
  cartaoNome?: string;

  parcelado?: boolean;
  compraId?: string;
  parcelaAtual?: number;
  totalParcelas?: number;
  valorTotalCompra?: number;

  recorrente?: boolean;
  recorrenciaId?: string;
  recorrenciaAtiva?: boolean;

  pago?: boolean;
  pagoEm?: string;
  movimentacaoId?: string;
  origem?: OrigemLancamento;
  observacao?: string;

  estornado?: boolean;
  estornadoEm?: string;

  userId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type MovimentacaoFinanceira = {
  id: string;
  userId: string;
  tipo: TipoMovimentacao;
  descricao: string;
  valor: number;
  data: string;
  mes: string;

  lancamentoId?: string;
  faturaId?: string;
  categoriaId?: string;
  categoriaNome?: string;

  contaOrigemId?: string;
  contaOrigemNome?: string;
  contaDestinoId?: string;
  contaDestinoNome?: string;

  cartaoId?: string;
  cartaoNome?: string;
  formaPagamento?: FormaPagamento;
  origem?: OrigemLancamento;

  estornada?: boolean;
  estornadaEm?: string;
  movimentacaoEstornoId?: string;
  observacao?: string;

  createdAt?: string;
  updatedAt?: string;
};

export type FaturaCartao = {
  id: string;
  userId: string;
  cartaoId: string;
  cartaoNome: string;
  mes: string;
  valorTotal: number;
  valorPago: number;
  status: "aberta" | "fechada" | "parcial" | "paga";
  dataFechamento: string;
  dataVencimento: string;
  contaPagamentoId?: string;
  contaPagamentoNome?: string;
  pagaEm?: string;
  movimentacaoId?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type MetaMensal = {
  id: string;
  categoriaId: string;
  categoriaNome: string;
  mes: string;
  limite: number;
  userId: string;
  createdAt?: string;
  updatedAt?: string;
};
