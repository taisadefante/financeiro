import { db } from "@/lib/firebase";
import {
  Cartao,
  ContaCorrente,
  FormaPagamento,
  Lancamento,
  MovimentacaoFinanceira,
  TipoLancamento,
} from "@/lib/types";
import { adicionarMeses, hoje, mesDaData } from "@/lib/utils";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  writeBatch,
} from "firebase/firestore";

export function criarIdGrupo() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function calcularSaldoConta(
  conta: ContaCorrente,
  movimentacoes: MovimentacaoFinanceira[],
) {
  return movimentacoes
    .filter((item) => !item.estornada)
    .reduce((saldo, item) => {
      const valor = Number(item.valor || 0);
      if (item.contaDestinoId === conta.id) return saldo + valor;
      if (item.contaOrigemId === conta.id) return saldo - valor;
      return saldo;
    }, Number(conta.saldoInicial || 0));
}

export function calcularFaturaCartao(
  cartaoId: string,
  lancamentos: Lancamento[],
  mes: string,
) {
  return lancamentos
    .filter(
      (item) =>
        item.tipo === "cartao" &&
        item.cartaoId === cartaoId &&
        item.mes === mes &&
        !item.estornado,
    )
    .reduce((total, item) => total + Number(item.valor || 0), 0);
}

export function calcularLimiteDisponivel(
  cartao: Cartao,
  lancamentos: Lancamento[],
) {
  const usado = lancamentos
    .filter(
      (item) =>
        item.tipo === "cartao" &&
        item.cartaoId === cartao.id &&
        !item.estornado &&
        !item.pago,
    )
    .reduce((total, item) => total + Number(item.valor || 0), 0);

  return Number(cartao.limite || 0) - usado;
}

type CriarLancamentoParams = {
  userId: string;
  descricao: string;
  valor: number;
  tipo: TipoLancamento;
  categoriaId: string;
  categoriaNome: string;
  data: string;
  observacao?: string;
  cartao?: Cartao;
  parcelas?: number;
  recorrente?: boolean;
  recorrencias?: number;
};

export async function criarLancamento({
  userId,
  descricao,
  valor,
  tipo,
  categoriaId,
  categoriaNome,
  data,
  observacao = "",
  cartao,
  parcelas = 1,
  recorrente = false,
  recorrencias = 6,
}: CriarLancamentoParams) {
  if (!userId) throw new Error("Usuário não autenticado.");
  if (!descricao.trim()) throw new Error("Informe a descrição.");
  if (valor <= 0) throw new Error("Informe um valor válido.");
  if (!categoriaId) throw new Error("Selecione a categoria.");
  if (tipo === "cartao" && !cartao) throw new Error("Selecione o cartão.");

  const quantidade = recorrente
    ? Math.max(1, recorrencias)
    : Math.max(1, parcelas);
  const grupoId = quantidade > 1 ? criarIdGrupo() : "";
  const valorItem = recorrente ? valor : valor / quantidade;
  const batch = writeBatch(db);
  const agora = new Date().toISOString();

  for (let indice = 0; indice < quantidade; indice += 1) {
    const dataItem = adicionarMeses(data, indice);
    const ref = doc(collection(db, "lancamentos"));

    batch.set(ref, {
      descricao:
        quantidade > 1 && !recorrente
          ? `${descricao.trim()} (${indice + 1}/${quantidade})`
          : descricao.trim(),
      valor: valorItem,
      tipo,
      categoriaId,
      categoriaNome,
      data: dataItem,
      mes: mesDaData(dataItem),
      dataCompra: data,
      dataVencimento: dataItem,
      dataPagamento: "",
      mesCompetencia: mesDaData(dataItem),
      mesPagamento: "",
      ...(tipo === "cartao"
        ? {
            formaPagamento: "cartao" as const,
            formaPagamentoId: cartao!.id,
            formaPagamentoNome: cartao!.nome,
          }
        : {}),
      contaId: "",
      contaNome: "",
      cartaoId: tipo === "cartao" ? cartao?.id || "" : "",
      cartaoNome: tipo === "cartao" ? cartao?.nome || "" : "",
      parcelado: !recorrente && quantidade > 1,
      compraId: !recorrente ? grupoId : "",
      parcelaAtual: indice + 1,
      totalParcelas: quantidade,
      valorTotalCompra: valor,
      recorrente,
      recorrenciaId: recorrente ? grupoId : "",
      recorrenciaAtiva: recorrente,
      pago: false,
      pagoEm: "",
      movimentacaoId: "",
      origem: tipo === "cartao" ? "cartao" : "manual",
      observacao: observacao.trim(),
      estornado: false,
      estornadoEm: "",
      userId,
      createdAt: agora,
      updatedAt: agora,
    });
  }

  await batch.commit();
}

type GastoRapidoParams = {
  userId: string;
  descricao: string;
  valor: number;
  categoriaId: string;
  categoriaNome: string;
  data: string;
  formaPagamento: FormaPagamento;
  conta?: ContaCorrente;
  cartao?: Cartao;
  observacao?: string;
};

export async function registrarGastoRapido(params: GastoRapidoParams) {
  const {
    userId,
    descricao,
    valor,
    categoriaId,
    categoriaNome,
    data,
    formaPagamento,
    conta,
    cartao,
    observacao = "",
  } = params;

  if (!descricao.trim()) throw new Error("Informe a descrição.");
  if (valor <= 0) throw new Error("Informe um valor válido.");
  if (!categoriaId) throw new Error("Selecione a categoria.");
  if (formaPagamento === "cartao" && !cartao) {
    throw new Error("Selecione o cartão.");
  }
  if (formaPagamento !== "cartao" && !conta) {
    throw new Error("Selecione a conta.");
  }

  const lancamentoRef = doc(collection(db, "lancamentos"));
  const movimentacaoRef = doc(collection(db, "movimentacoes"));
  const agora = new Date().toISOString();
  const mes = mesDaData(data);
  const noCartao = formaPagamento === "cartao";

  await runTransaction(db, async (transaction) => {
    transaction.set(lancamentoRef, {
      descricao: descricao.trim(),
      valor,
      tipo: noCartao ? "cartao" : "despesa",
      categoriaId,
      categoriaNome,
      data,
      mes,
      dataCompra: data,
      dataVencimento: data,
      dataPagamento: noCartao ? "" : data,
      mesCompetencia: mes,
      mesPagamento: noCartao ? "" : mes,
      formaPagamento,
      formaPagamentoId: noCartao ? cartao?.id : conta?.id,
      formaPagamentoNome: noCartao ? cartao?.nome : conta?.nome,
      contaId: noCartao ? "" : conta?.id || "",
      contaNome: noCartao ? "" : conta?.nome || "",
      cartaoId: noCartao ? cartao?.id || "" : "",
      cartaoNome: noCartao ? cartao?.nome || "" : "",
      parcelado: false,
      compraId: "",
      parcelaAtual: 1,
      totalParcelas: 1,
      valorTotalCompra: valor,
      recorrente: false,
      recorrenciaId: "",
      recorrenciaAtiva: false,
      pago: !noCartao,
      pagoEm: noCartao ? "" : data,
      movimentacaoId: movimentacaoRef.id,
      origem: "lancamento_rapido",
      observacao: observacao.trim(),
      estornado: false,
      estornadoEm: "",
      userId,
      createdAt: agora,
      updatedAt: agora,
    });

    transaction.set(movimentacaoRef, {
      userId,
      tipo: noCartao ? "compra_cartao" : "saida",
      descricao: descricao.trim(),
      valor,
      data,
      mes,
      lancamentoId: lancamentoRef.id,
      categoriaId,
      categoriaNome,
      contaOrigemId: noCartao ? "" : conta?.id || "",
      contaOrigemNome: noCartao ? "" : conta?.nome || "",
      contaDestinoId: "",
      contaDestinoNome: "",
      cartaoId: noCartao ? cartao?.id || "" : "",
      cartaoNome: noCartao ? cartao?.nome || "" : "",
      formaPagamento,
      origem: "lancamento_rapido",
      estornada: false,
      estornadaEm: "",
      observacao: observacao.trim(),
      createdAt: agora,
      updatedAt: agora,
    });
  });

  return lancamentoRef.id;
}

export async function pagarLancamento(params: {
  userId: string;
  lancamento: Lancamento;
  conta: ContaCorrente;
  dataPagamento: string;
  formaPagamento: Exclude<FormaPagamento, "cartao">;
}) {
  const { userId, lancamento, conta, dataPagamento, formaPagamento } = params;
  const lancamentoRef = doc(db, "lancamentos", lancamento.id);
  const movimentacaoRef = doc(collection(db, "movimentacoes"));

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(lancamentoRef);
    if (!snapshot.exists()) throw new Error("Lançamento não encontrado.");

    const atual = snapshot.data() as Lancamento;
    if (atual.userId !== userId) throw new Error("Lançamento inválido.");
    if (atual.pago) throw new Error("O lançamento já está pago.");

    const entrada = atual.tipo === "receita";
    const agora = new Date().toISOString();

    transaction.update(lancamentoRef, {
      pago: true,
      pagoEm: dataPagamento,
      dataPagamento,
      mesPagamento: mesDaData(dataPagamento),
      formaPagamento,
      formaPagamentoId: conta.id,
      formaPagamentoNome: conta.nome,
      contaId: conta.id,
      contaNome: conta.nome,
      movimentacaoId: movimentacaoRef.id,
      estornado: false,
      estornadoEm: "",
      updatedAt: agora,
    });

    transaction.set(movimentacaoRef, {
      userId,
      tipo: entrada ? "entrada" : "saida",
      descricao: atual.descricao,
      valor: Number(atual.valor || 0),
      data: dataPagamento,
      mes: mesDaData(dataPagamento),
      lancamentoId: lancamento.id,
      categoriaId: atual.categoriaId,
      categoriaNome: atual.categoriaNome,
      contaOrigemId: entrada ? "" : conta.id,
      contaOrigemNome: entrada ? "" : conta.nome,
      contaDestinoId: entrada ? conta.id : "",
      contaDestinoNome: entrada ? conta.nome : "",
      cartaoId: "",
      cartaoNome: "",
      formaPagamento,
      origem: atual.origem || "manual",
      estornada: false,
      estornadaEm: "",
      observacao: atual.observacao || "",
      createdAt: agora,
      updatedAt: agora,
    });
  });
}

export async function estornarLancamento(
  userId: string,
  lancamento: Lancamento,
) {
  if (!lancamento.pago || !lancamento.movimentacaoId) {
    throw new Error("O lançamento não possui pagamento para estornar.");
  }

  const lancamentoRef = doc(db, "lancamentos", lancamento.id);
  const movimentacaoRef = doc(
    db,
    "movimentacoes",
    lancamento.movimentacaoId,
  );
  const estornoRef = doc(collection(db, "movimentacoes"));
  const agora = new Date().toISOString();

  await runTransaction(db, async (transaction) => {
    const [snapLancamento, snapMovimentacao] = await Promise.all([
      transaction.get(lancamentoRef),
      transaction.get(movimentacaoRef),
    ]);

    if (!snapLancamento.exists() || !snapMovimentacao.exists()) {
      throw new Error("Dados do pagamento não encontrados.");
    }

    if (snapLancamento.data().userId !== userId) {
      throw new Error("Lançamento inválido.");
    }

    const mov = snapMovimentacao.data() as MovimentacaoFinanceira;
    if (mov.estornada) throw new Error("O pagamento já foi estornado.");

    transaction.update(lancamentoRef, {
      pago: false,
      pagoEm: "",
      dataPagamento: "",
      mesPagamento: "",
      formaPagamento: "",
      formaPagamentoId: "",
      formaPagamentoNome: "",
      contaId: "",
      contaNome: "",
      movimentacaoId: "",
      estornado: true,
      estornadoEm: agora,
      updatedAt: agora,
    });

    transaction.update(movimentacaoRef, {
      estornada: true,
      estornadaEm: agora,
      movimentacaoEstornoId: estornoRef.id,
      updatedAt: agora,
    });

    transaction.set(estornoRef, {
      userId,
      tipo: "estorno",
      descricao: `Estorno: ${lancamento.descricao}`,
      valor: Number(lancamento.valor || 0),
      data: hoje(),
      mes: mesDaData(hoje()),
      lancamentoId: lancamento.id,
      categoriaId: lancamento.categoriaId,
      categoriaNome: lancamento.categoriaNome,
      contaOrigemId: mov.contaDestinoId || "",
      contaOrigemNome: mov.contaDestinoNome || "",
      contaDestinoId: mov.contaOrigemId || "",
      contaDestinoNome: mov.contaOrigemNome || "",
      cartaoId: mov.cartaoId || "",
      cartaoNome: mov.cartaoNome || "",
      formaPagamento: mov.formaPagamento,
      origem: mov.origem,
      estornada: false,
      estornadaEm: "",
      movimentacaoEstornoId: movimentacaoRef.id,
      observacao: mov.observacao || "",
      createdAt: agora,
      updatedAt: agora,
    });
  });
}

export async function pagarFatura(params: {
  userId: string;
  cartao: Cartao;
  conta: ContaCorrente;
  lancamentos: Lancamento[];
  mes: string;
  dataPagamento: string;
}) {
  const { userId, cartao, conta, lancamentos, mes, dataPagamento } = params;
  const abertos = lancamentos.filter(
    (item) =>
      item.cartaoId === cartao.id &&
      item.tipo === "cartao" &&
      item.mes === mes &&
      !item.pago &&
      !item.estornado,
  );

  if (!abertos.length) throw new Error("Não há fatura aberta neste mês.");

  const total = abertos.reduce(
    (soma, item) => soma + Number(item.valor || 0),
    0,
  );
  const movimentacaoRef = doc(collection(db, "movimentacoes"));
  const faturaRef = doc(collection(db, "faturas"));
  const agora = new Date().toISOString();

  await runTransaction(db, async (transaction) => {
    transaction.set(movimentacaoRef, {
      userId,
      tipo: "pagamento_fatura",
      descricao: `Pagamento da fatura ${cartao.nome} - ${mes}`,
      valor: total,
      data: dataPagamento,
      mes: mesDaData(dataPagamento),
      faturaId: faturaRef.id,
      contaOrigemId: conta.id,
      contaOrigemNome: conta.nome,
      contaDestinoId: "",
      contaDestinoNome: "",
      cartaoId: cartao.id,
      cartaoNome: cartao.nome,
      formaPagamento: "conta_corrente",
      origem: "fatura",
      estornada: false,
      estornadaEm: "",
      observacao: "",
      createdAt: agora,
      updatedAt: agora,
    });

    transaction.set(faturaRef, {
      userId,
      cartaoId: cartao.id,
      cartaoNome: cartao.nome,
      mes,
      valorTotal: total,
      valorPago: total,
      status: "paga",
      dataFechamento: "",
      dataVencimento: dataPagamento,
      contaPagamentoId: conta.id,
      contaPagamentoNome: conta.nome,
      pagaEm: dataPagamento,
      movimentacaoId: movimentacaoRef.id,
      createdAt: agora,
      updatedAt: agora,
    });

    abertos.forEach((item) => {
      transaction.update(doc(db, "lancamentos", item.id), {
        pago: true,
        pagoEm: dataPagamento,
        dataPagamento,
        mesPagamento: mesDaData(dataPagamento),
        movimentacaoId: movimentacaoRef.id,
        updatedAt: agora,
      });
    });
  });
}

export async function transferirEntreContas(params: {
  userId: string;
  contaOrigem: ContaCorrente;
  contaDestino: ContaCorrente;
  valor: number;
  data: string;
  observacao?: string;
}) {
  const { userId, contaOrigem, contaDestino, valor, data, observacao = "" } =
    params;

  if (contaOrigem.id === contaDestino.id) {
    throw new Error("Escolha contas diferentes.");
  }
  if (valor <= 0) throw new Error("Informe um valor válido.");

  const ref = doc(collection(db, "movimentacoes"));
  const agora = new Date().toISOString();

  await runTransaction(db, async (transaction) => {
    transaction.set(ref, {
      userId,
      tipo: "transferencia",
      descricao: `Transferência: ${contaOrigem.nome} → ${contaDestino.nome}`,
      valor,
      data,
      mes: mesDaData(data),
      contaOrigemId: contaOrigem.id,
      contaOrigemNome: contaOrigem.nome,
      contaDestinoId: contaDestino.id,
      contaDestinoNome: contaDestino.nome,
      cartaoId: "",
      cartaoNome: "",
      origem: "transferencia",
      estornada: false,
      estornadaEm: "",
      observacao: observacao.trim(),
      createdAt: agora,
      updatedAt: agora,
    });
  });
}

export async function excluirLancamentoSeguro(
  userId: string,
  lancamento: Lancamento,
) {
  if (lancamento.userId !== userId) throw new Error("Lançamento inválido.");
  if (lancamento.pago) {
    throw new Error("Estorne o pagamento antes de excluir.");
  }
  await deleteDoc(doc(db, "lancamentos", lancamento.id));
}


export type EscopoEdicaoLancamento = "atual" | "proximos";

export type DadosEdicaoLancamento = {
  descricao: string;
  valor: number;
  tipo: TipoLancamento;
  categoriaId: string;
  categoriaNome: string;
  data: string;
  observacao?: string;
  cartao?: Cartao;
};

/**
 * Edita um lançamento isolado ou o lançamento atual e os próximos
 * pertencentes ao mesmo parcelamento/recorrência.
 *
 * Regras:
 * - lançamentos pagos não são editados, pois possuem movimentação financeira;
 * - em "proximos", as datas mensais são recalculadas a partir da nova data;
 * - o valor informado é o valor individual de cada lançamento/parcela;
 * - nunca envia undefined ao Firestore.
 */
export async function editarLancamento(params: {
  userId: string;
  lancamento: Lancamento;
  lancamentos: Lancamento[];
  dados: DadosEdicaoLancamento;
  escopo: EscopoEdicaoLancamento;
}) {
  const { userId, lancamento, lancamentos, dados, escopo } = params;

  if (!userId) throw new Error("Usuário não autenticado.");
  if (lancamento.userId !== userId) throw new Error("Lançamento inválido.");
  if (lancamento.pago) {
    throw new Error(
      "Este lançamento já está pago. Estorne o pagamento antes de editar.",
    );
  }
  if (!dados.descricao.trim()) throw new Error("Informe a descrição.");
  if (Number(dados.valor) <= 0) throw new Error("Informe um valor válido.");
  if (!dados.categoriaId) throw new Error("Selecione a categoria.");
  if (dados.tipo === "cartao" && !dados.cartao) {
    throw new Error("Selecione o cartão.");
  }

  const grupoCompra = lancamento.compraId || "";
  const grupoRecorrencia = lancamento.recorrenciaId || "";
  const possuiGrupo = Boolean(grupoCompra || grupoRecorrencia);

  let selecionados: Lancamento[] = [lancamento];

  if (escopo === "proximos" && possuiGrupo) {
    selecionados = lancamentos
      .filter((item) => {
        if (item.userId !== userId || item.pago) return false;

        const mesmoGrupo = grupoCompra
          ? item.compraId === grupoCompra
          : item.recorrenciaId === grupoRecorrencia;

        const parcelaAtualBase = Number(lancamento.parcelaAtual || 1);
        const parcelaItem = Number(item.parcelaAtual || 1);

        return mesmoGrupo && parcelaItem >= parcelaAtualBase;
      })
      .sort(
        (a, b) =>
          Number(a.parcelaAtual || 1) - Number(b.parcelaAtual || 1),
      );
  }

  if (!selecionados.length) {
    throw new Error("Nenhum lançamento disponível para edição.");
  }

  const batch = writeBatch(db);
  const agora = new Date().toISOString();
  const parcelaBase = Number(lancamento.parcelaAtual || 1);

  selecionados.forEach((item) => {
    const deslocamento =
      escopo === "proximos"
        ? Number(item.parcelaAtual || parcelaBase) - parcelaBase
        : 0;

    const novaData = adicionarMeses(dados.data, deslocamento);
    const totalParcelas = Number(item.totalParcelas || 1);
    const parcelaAtual = Number(item.parcelaAtual || 1);
    const parcelado = Boolean(item.parcelado && totalParcelas > 1);

    const descricaoFinal = parcelado
      ? `${dados.descricao.trim()} (${parcelaAtual}/${totalParcelas})`
      : dados.descricao.trim();

    const atualizacao: Record<string, unknown> = {
      descricao: descricaoFinal,
      valor: Number(dados.valor),
      tipo: dados.tipo,
      categoriaId: dados.categoriaId,
      categoriaNome: dados.categoriaNome,
      data: novaData,
      mes: mesDaData(novaData),
      dataVencimento: novaData,
      mesCompetencia: mesDaData(novaData),
      observacao: (dados.observacao || "").trim(),
      cartaoId: dados.tipo === "cartao" ? dados.cartao!.id : "",
      cartaoNome: dados.tipo === "cartao" ? dados.cartao!.nome : "",
      contaId: "",
      contaNome: "",
      updatedAt: agora,
    };

    if (dados.tipo === "cartao") {
      atualizacao.formaPagamento = "cartao";
      atualizacao.formaPagamentoId = dados.cartao!.id;
      atualizacao.formaPagamentoNome = dados.cartao!.nome;
      atualizacao.origem = "cartao";
    } else {
      atualizacao.formaPagamento = "";
      atualizacao.formaPagamentoId = "";
      atualizacao.formaPagamentoNome = "";
      atualizacao.origem = "manual";
    }

    batch.update(doc(db, "lancamentos", item.id), atualizacao);
  });

  await batch.commit();

  return {
    editados: selecionados.length,
    ignoradosPagos:
      escopo === "proximos" && possuiGrupo
        ? lancamentos.filter((item) => {
            const mesmoGrupo = grupoCompra
              ? item.compraId === grupoCompra
              : item.recorrenciaId === grupoRecorrencia;
            return mesmoGrupo && item.pago;
          }).length
        : 0,
  };
}
