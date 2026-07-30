"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  ContaCorrente,
  MovimentacaoFinanceira,
} from "@/lib/types";
import { moeda } from "@/lib/utils";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CalendarDays,
  Edit3,
  History,
  PencilLine,
  Plus,
  Search,
  Trash2,
  WalletCards,
  X,
} from "lucide-react";
import {
  FormEvent,
  MouseEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

type MovimentacaoDetalhada =
  MovimentacaoFinanceira & {
    tipo?: string;
    origem?: string;
    categoriaMovimentacao?: string;

    valor?: number;
    data?: string;
    dataPagamento?: string;
    dataRecebimento?: string;

    descricao?: string;
    observacao?: string;

    contaId?: string;
    contaNome?: string;

    contaOrigemId?: string;
    contaOrigemNome?: string;

    contaDestinoId?: string;
    contaDestinoNome?: string;

    lancamentoId?: string;
    cartaoId?: string;
    cartaoNome?: string;

    competencia?: string;

    createdAt?: string;
    updatedAt?: string;
  };

type TipoExtrato =
  | "entrada"
  | "saida"
  | "transferencia_entrada"
  | "transferencia_saida";

type ItemExtrato = {
  movimentacao: MovimentacaoDetalhada;
  tipo: TipoExtrato;
  valorAssinado: number;
  data: string;
  descricao: string;
};

function hoje() {
  const data = new Date();

  return `${data.getFullYear()}-${String(
    data.getMonth() + 1,
  ).padStart(2, "0")}-${String(
    data.getDate(),
  ).padStart(2, "0")}`;
}

function mesAtual() {
  return hoje().slice(0, 7);
}

function formatarData(
  data?: string | null,
) {
  if (!data) {
    return "Não informada";
  }

  const dataLimpa = String(data).slice(
    0,
    10,
  );

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(
      dataLimpa,
    )
  ) {
    const [ano, mes, dia] =
      dataLimpa.split("-");

    return `${dia}/${mes}/${ano}`;
  }

  return data;
}

function normalizar(
  valor?: string | null,
) {
  return String(valor || "")
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .trim()
    .toLowerCase();
}

function dataMovimentacao(
  movimentacao: MovimentacaoDetalhada,
) {
  const candidatos = [
    movimentacao.dataPagamento,
    movimentacao.dataRecebimento,
    movimentacao.data,
    movimentacao.createdAt,
  ];

  for (const candidato of candidatos) {
    if (
      typeof candidato === "string" &&
      /^\d{4}-\d{2}-\d{2}/.test(
        candidato,
      )
    ) {
      return candidato.slice(0, 10);
    }
  }

  return "";
}

function ehTransferencia(
  movimentacao: MovimentacaoDetalhada,
) {
  return (
    normalizar(movimentacao.tipo) ===
      "transferencia" ||
    Boolean(
      movimentacao.contaOrigemId &&
        movimentacao.contaDestinoId,
    )
  );
}

function tipoMovimentacaoComum(
  movimentacao: MovimentacaoDetalhada,
) {
  const tipo = normalizar(
    movimentacao.tipo,
  );

  const origem = normalizar(
    movimentacao.origem,
  );

  const categoria = normalizar(
    movimentacao.categoriaMovimentacao,
  );

  const texto = [
    tipo,
    origem,
    categoria,
    normalizar(
      movimentacao.descricao,
    ),
  ].join(" ");

  if (
    [
      "entrada",
      "receita",
      "credito",
      "recebimento",
      "deposito",
      "ajuste_entrada",
    ].includes(tipo) ||
    texto.includes("recebimento") ||
    texto.includes("receita")
  ) {
    return "entrada";
  }

  if (
    [
      "saida",
      "despesa",
      "debito",
      "pagamento",
      "saque",
      "ajuste_saida",
    ].includes(tipo) ||
    texto.includes("pagamento") ||
    texto.includes("despesa")
  ) {
    return "saida";
  }

  return null;
}

function contaVinculadaMovimentacao(
  movimentacao: MovimentacaoDetalhada,
  contaId: string,
) {
  if (ehTransferencia(movimentacao)) {
    return (
      movimentacao.contaOrigemId ===
        contaId ||
      movimentacao.contaDestinoId ===
        contaId
    );
  }

  return (
    movimentacao.contaId ===
      contaId ||
    movimentacao.contaOrigemId ===
      contaId ||
    movimentacao.contaDestinoId ===
      contaId
  );
}

function converterParaItemExtrato(
  movimentacao: MovimentacaoDetalhada,
  contaId: string,
): ItemExtrato | null {
  const valor = Math.abs(
    Number(movimentacao.valor || 0),
  );

  if (
    valor <= 0 ||
    !contaVinculadaMovimentacao(
      movimentacao,
      contaId,
    )
  ) {
    return null;
  }

  const data =
    dataMovimentacao(movimentacao);

  const descricao =
    movimentacao.descricao ||
    movimentacao.observacao ||
    "Movimentação financeira";

  if (ehTransferencia(movimentacao)) {
    if (
      movimentacao.contaOrigemId ===
      contaId
    ) {
      return {
        movimentacao,
        tipo: "transferencia_saida",
        valorAssinado: -valor,
        data,
        descricao,
      };
    }

    if (
      movimentacao.contaDestinoId ===
      contaId
    ) {
      return {
        movimentacao,
        tipo: "transferencia_entrada",
        valorAssinado: valor,
        data,
        descricao,
      };
    }

    return null;
  }

  const tipo =
    tipoMovimentacaoComum(
      movimentacao,
    );

  if (tipo === "entrada") {
    return {
      movimentacao,
      tipo: "entrada",
      valorAssinado: valor,
      data,
      descricao,
    };
  }

  if (tipo === "saida") {
    return {
      movimentacao,
      tipo: "saida",
      valorAssinado: -valor,
      data,
      descricao,
    };
  }

  return null;
}

function calcularSaldoAtual(
  conta: ContaCorrente,
  movimentacoes: MovimentacaoDetalhada[],
) {
  const saldoInicial = Number(
    conta.saldoInicial || 0,
  );

  return movimentacoes.reduce(
    (saldo, movimentacao) => {
      const item =
        converterParaItemExtrato(
          movimentacao,
          conta.id,
        );

      return (
        saldo +
        Number(
          item?.valorAssinado || 0,
        )
      );
    },
    saldoInicial,
  );
}

function tituloTipoMovimentacao(
  item: ItemExtrato,
) {
  const origem = normalizar(
    item.movimentacao.origem,
  );

  if (
    origem === "pagamento_fatura"
  ) {
    return "Pagamento de fatura";
  }

  if (
    origem === "pagamento_lancamento"
  ) {
    return "Pagamento de conta";
  }

  if (
    origem === "recebimento_lancamento"
  ) {
    return "Recebimento";
  }

  if (
    origem === "ajuste_saldo"
  ) {
    return "Ajuste de saldo";
  }

  const nomes: Record<
    TipoExtrato,
    string
  > = {
    entrada: "Entrada",
    saida: "Saída",
    transferencia_entrada:
      "Transferência recebida",
    transferencia_saida:
      "Transferência enviada",
  };

  return nomes[item.tipo];
}

export default function ContasPage() {
  const { user } = useAuth();

  const [contas, setContas] =
    useState<ContaCorrente[]>([]);

  const [
    movimentacoes,
    setMovimentacoes,
  ] = useState<
    MovimentacaoDetalhada[]
  >([]);

  const [
    modalContaAberta,
    setModalContaAberta,
  ] = useState(false);

  const [
    modalTransferenciaAberta,
    setModalTransferenciaAberta,
  ] = useState(false);

  const [
    contaExtrato,
    setContaExtrato,
  ] =
    useState<ContaCorrente | null>(
      null,
    );

  const [
    contaAjuste,
    setContaAjuste,
  ] =
    useState<ContaCorrente | null>(
      null,
    );

  const [
    editando,
    setEditando,
  ] =
    useState<ContaCorrente | null>(
      null,
    );

  const [nome, setNome] =
    useState("");

  const [banco, setBanco] =
    useState("");

  const [
    saldoInicial,
    setSaldoInicial,
  ] = useState(0);

  const [tipo, setTipo] =
    useState<
      NonNullable<
        ContaCorrente["tipo"]
      >
    >("corrente");

  const [
    contaOrigemId,
    setContaOrigemId,
  ] = useState("");

  const [
    contaDestinoId,
    setContaDestinoId,
  ] = useState("");

  const [
    valorTransferencia,
    setValorTransferencia,
  ] = useState(0);

  const [
    dataTransferencia,
    setDataTransferencia,
  ] = useState(hoje());

  const [
    descricaoTransferencia,
    setDescricaoTransferencia,
  ] = useState("");

  const [
    observacaoTransferencia,
    setObservacaoTransferencia,
  ] = useState("");

  const [
    novoSaldo,
    setNovoSaldo,
  ] = useState(0);

  const [
    dataAjuste,
    setDataAjuste,
  ] = useState(hoje());

  const [
    motivoAjuste,
    setMotivoAjuste,
  ] = useState("");

  const [
    mesExtrato,
    setMesExtrato,
  ] = useState(mesAtual());

  const [
    buscaExtrato,
    setBuscaExtrato,
  ] = useState("");

  const [salvando, setSalvando] =
    useState(false);

  const [
    erroTransferencia,
    setErroTransferencia,
  ] = useState("");

  const [
    erroAjuste,
    setErroAjuste,
  ] = useState("");

  useEffect(() => {
    if (!user) {
      setContas([]);
      setMovimentacoes([]);
      return;
    }

    const filtro = where(
      "userId",
      "==",
      user.uid,
    );

    const unsubscribeContas =
      onSnapshot(
        query(
          collection(db, "contas"),
          filtro,
        ),
        (snapshot) => {
          setContas(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as ContaCorrente[],
          );
        },
      );

    const unsubscribeMovimentacoes =
      onSnapshot(
        query(
          collection(
            db,
            "movimentacoes",
          ),
          filtro,
        ),
        (snapshot) => {
          setMovimentacoes(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as MovimentacaoDetalhada[],
          );
        },
      );

    return () => {
      unsubscribeContas();
      unsubscribeMovimentacoes();
    };
  }, [user]);

  const saldos = useMemo(
    () =>
      Object.fromEntries(
        contas.map((conta) => [
          conta.id,
          calcularSaldoAtual(
            conta,
            movimentacoes,
          ),
        ]),
      ) as Record<string, number>,
    [contas, movimentacoes],
  );

  const saldoTotal = useMemo(
    () =>
      Object.values(saldos).reduce(
        (total, saldo) =>
          total + saldo,
        0,
      ),
    [saldos],
  );

  const transferencias = useMemo(
    () =>
      movimentacoes
        .filter(ehTransferencia)
        .sort((a, b) =>
          dataMovimentacao(b).localeCompare(
            dataMovimentacao(a),
          ),
        ),
    [movimentacoes],
  );

  const contaOrigem = useMemo(
    () =>
      contas.find(
        (conta) =>
          conta.id === contaOrigemId,
      ) || null,
    [contas, contaOrigemId],
  );

  const contaDestino = useMemo(
    () =>
      contas.find(
        (conta) =>
          conta.id === contaDestinoId,
      ) || null,
    [contas, contaDestinoId],
  );

  const saldoOrigem =
    contaOrigem
      ? Number(
          saldos[contaOrigem.id] ||
            0,
        )
      : 0;

  const itensExtrato =
    useMemo<ItemExtrato[]>(() => {
      if (!contaExtrato) {
        return [];
      }

      const termo =
        normalizar(buscaExtrato);

      return movimentacoes
        .map((movimentacao) =>
          converterParaItemExtrato(
            movimentacao,
            contaExtrato.id,
          ),
        )
        .filter(
          (
            item,
          ): item is ItemExtrato =>
            Boolean(item),
        )
        .filter((item) => {
          const correspondeMes =
            !mesExtrato ||
            item.data.startsWith(
              mesExtrato,
            );

          if (!correspondeMes) {
            return false;
          }

          if (!termo) {
            return true;
          }

          return normalizar(
            [
              item.descricao,
              item.movimentacao
                .observacao,
              item.movimentacao
                .contaOrigemNome,
              item.movimentacao
                .contaDestinoNome,
              item.movimentacao
                .cartaoNome,
              tituloTipoMovimentacao(
                item,
              ),
              item.valorAssinado,
              item.data,
            ].join(" "),
          ).includes(termo);
        })
        .sort((a, b) => {
          if (a.data !== b.data) {
            return b.data.localeCompare(
              a.data,
            );
          }

          return String(
            b.movimentacao.createdAt ||
              "",
          ).localeCompare(
            String(
              a.movimentacao.createdAt ||
                "",
            ),
          );
        });
    }, [
      contaExtrato,
      movimentacoes,
      mesExtrato,
      buscaExtrato,
    ]);

  const resumoExtrato = useMemo(
    () =>
      itensExtrato.reduce(
        (resumo, item) => {
          if (
            item.valorAssinado > 0
          ) {
            resumo.entradas +=
              item.valorAssinado;
          } else {
            resumo.saidas +=
              Math.abs(
                item.valorAssinado,
              );
          }

          return resumo;
        },
        {
          entradas: 0,
          saidas: 0,
        },
      ),
    [itensExtrato],
  );

  function limparConta() {
    setEditando(null);
    setNome("");
    setBanco("");
    setSaldoInicial(0);
    setTipo("corrente");
  }

  function abrirConta(
    conta?: ContaCorrente,
  ) {
    if (conta) {
      setEditando(conta);
      setNome(conta.nome);
      setBanco(conta.banco || "");

      setSaldoInicial(
        Number(
          conta.saldoInicial || 0,
        ),
      );

      setTipo(
        conta.tipo || "corrente",
      );
    } else {
      limparConta();
    }

    setModalContaAberta(true);
  }

  function fecharConta() {
    if (salvando) return;

    setModalContaAberta(false);
    limparConta();
  }

  function abrirExtrato(
    conta: ContaCorrente,
  ) {
    setContaExtrato(conta);
    setMesExtrato(mesAtual());
    setBuscaExtrato("");
  }

  function fecharExtrato() {
    setContaExtrato(null);
    setBuscaExtrato("");
  }

  function abrirAjuste(
    conta: ContaCorrente,
    evento?: MouseEvent,
  ) {
    evento?.stopPropagation();

    setContaAjuste(conta);

    setNovoSaldo(
      Number(
        saldos[conta.id] || 0,
      ),
    );

    setDataAjuste(hoje());
    setMotivoAjuste("");
    setErroAjuste("");
  }

  function fecharAjuste() {
    if (salvando) return;

    setContaAjuste(null);
    setNovoSaldo(0);
    setMotivoAjuste("");
    setErroAjuste("");
  }

  function limparTransferencia() {
    setContaOrigemId("");
    setContaDestinoId("");
    setValorTransferencia(0);
    setDataTransferencia(hoje());

    setDescricaoTransferencia(
      "Transferência entre contas",
    );

    setObservacaoTransferencia("");
    setErroTransferencia("");
  }

  function abrirTransferencia(
    origemId?: string,
    evento?: MouseEvent,
  ) {
    evento?.stopPropagation();

    limparTransferencia();

    if (origemId) {
      setContaOrigemId(origemId);
    }

    setModalTransferenciaAberta(
      true,
    );
  }

  function fecharTransferencia() {
    if (salvando) return;

    setModalTransferenciaAberta(
      false,
    );

    limparTransferencia();
  }

  async function salvarConta(
    evento: FormEvent,
  ) {
    evento.preventDefault();

    if (!user || salvando) {
      return;
    }

    if (!nome.trim()) {
      alert(
        "Informe o nome da conta.",
      );
      return;
    }

    try {
      setSalvando(true);

      const dados = {
        nome: nome.trim(),
        banco: banco.trim(),
        saldoInicial: Number(
          saldoInicial || 0,
        ),
        tipo,
        ativa: true,
        updatedAt:
          new Date().toISOString(),
      };

      if (editando) {
        await updateDoc(
          doc(
            db,
            "contas",
            editando.id,
          ),
          dados,
        );
      } else {
        await addDoc(
          collection(db, "contas"),
          {
            ...dados,
            userId: user.uid,
            createdAt:
              new Date().toISOString(),
          },
        );
      }

      setModalContaAberta(false);
      limparConta();
    } catch (erro) {
      alert(
        erro instanceof Error
          ? erro.message
          : "Não foi possível salvar a conta.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function salvarAjusteSaldo(
    evento: FormEvent,
  ) {
    evento.preventDefault();

    if (
      !user ||
      !contaAjuste ||
      salvando
    ) {
      return;
    }

    try {
      setErroAjuste("");

      const saldoAtual = Number(
        saldos[contaAjuste.id] || 0,
      );

      const saldoDesejado =
        Number(novoSaldo);

      if (
        !Number.isFinite(
          saldoDesejado,
        )
      ) {
        throw new Error(
          "Informe um saldo válido.",
        );
      }

      const diferenca =
        saldoDesejado - saldoAtual;

      if (
        Math.abs(diferenca) < 0.005
      ) {
        throw new Error(
          "O novo saldo é igual ao saldo atual.",
        );
      }

      if (!dataAjuste) {
        throw new Error(
          "Informe a data do ajuste.",
        );
      }

      setSalvando(true);

      const agora =
        new Date().toISOString();

      await addDoc(
        collection(
          db,
          "movimentacoes",
        ),
        {
          userId: user.uid,

          tipo:
            diferenca > 0
              ? "ajuste_entrada"
              : "ajuste_saida",

          origem: "ajuste_saldo",

          categoriaMovimentacao:
            "ajuste_saldo",

          valor: Math.abs(diferenca),

          data: dataAjuste,

          descricao:
            diferenca > 0
              ? `Ajuste positivo de saldo — ${contaAjuste.nome}`
              : `Ajuste negativo de saldo — ${contaAjuste.nome}`,

          observacao:
            motivoAjuste.trim() ||
            `Saldo alterado de ${moeda(
              saldoAtual,
            )} para ${moeda(
              saldoDesejado,
            )}.`,

          contaId: contaAjuste.id,
          contaNome:
            contaAjuste.nome,

          createdAt: agora,
          updatedAt: agora,
        },
      );

      fecharAjuste();
    } catch (erro) {
      setErroAjuste(
        erro instanceof Error
          ? erro.message
          : "Não foi possível ajustar o saldo.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function salvarTransferencia(
    evento: FormEvent,
  ) {
    evento.preventDefault();

    if (!user || salvando) {
      return;
    }

    try {
      setErroTransferencia("");

      if (!contaOrigem) {
        throw new Error(
          "Selecione a conta de origem.",
        );
      }

      if (!contaDestino) {
        throw new Error(
          "Selecione a conta de destino.",
        );
      }

      if (
        contaOrigem.id ===
        contaDestino.id
      ) {
        throw new Error(
          "A conta de destino deve ser diferente da conta de origem.",
        );
      }

      const valor = Number(
        valorTransferencia,
      );

      if (
        !Number.isFinite(valor) ||
        valor <= 0
      ) {
        throw new Error(
          "Informe um valor válido para a transferência.",
        );
      }

      if (valor > saldoOrigem) {
        throw new Error(
          `Saldo insuficiente. A conta de origem possui ${moeda(
            saldoOrigem,
          )}.`,
        );
      }

      if (!dataTransferencia) {
        throw new Error(
          "Informe a data da transferência.",
        );
      }

      setSalvando(true);

      const agora =
        new Date().toISOString();

      await addDoc(
        collection(
          db,
          "movimentacoes",
        ),
        {
          userId: user.uid,

          tipo: "transferencia",

          valor,

          data: dataTransferencia,

          descricao:
            descricaoTransferencia.trim() ||
            "Transferência entre contas",

          observacao:
            observacaoTransferencia.trim(),

          contaOrigemId:
            contaOrigem.id,

          contaOrigemNome:
            contaOrigem.nome,

          contaDestinoId:
            contaDestino.id,

          contaDestinoNome:
            contaDestino.nome,

          createdAt: agora,
          updatedAt: agora,
        },
      );

      setModalTransferenciaAberta(
        false,
      );

      limparTransferencia();
    } catch (erro) {
      setErroTransferencia(
        erro instanceof Error
          ? erro.message
          : "Não foi possível realizar a transferência.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function excluirConta(
    conta: ContaCorrente,
    evento?: MouseEvent,
  ) {
    evento?.stopPropagation();

    const vinculada =
      movimentacoes.some(
        (movimentacao) =>
          contaVinculadaMovimentacao(
            movimentacao,
            conta.id,
          ),
      );

    if (vinculada) {
      alert(
        "A conta possui movimentações e não pode ser excluída.",
      );
      return;
    }

    if (
      confirm(
        `Excluir a conta "${conta.nome}"?`,
      )
    ) {
      await deleteDoc(
        doc(
          db,
          "contas",
          conta.id,
        ),
      );
    }
  }

  async function excluirTransferencia(
    transferencia: MovimentacaoDetalhada,
  ) {
    const confirmar = confirm(
      `Excluir a transferência de ${moeda(
        Number(
          transferencia.valor || 0,
        ),
      )} entre "${
        transferencia.contaOrigemNome ||
        "Conta de origem"
      }" e "${
        transferencia.contaDestinoNome ||
        "Conta de destino"
      }"?`,
    );

    if (!confirmar) return;

    try {
      await deleteDoc(
        doc(
          db,
          "movimentacoes",
          transferencia.id,
        ),
      );
    } catch (erro) {
      alert(
        erro instanceof Error
          ? erro.message
          : "Não foi possível excluir a transferência.",
      );
    }
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">
              Contas e bancos
            </h1>

            <p className="text-secondary mb-0">
              O saldo aumenta somente após
              recebimentos e diminui somente
              após pagamentos vinculados à
              conta.
            </p>
          </div>

          <div className="d-flex flex-wrap gap-2 align-items-stretch">
            <div className="bg-white shadow-sm px-4 py-3 rounded-4">
              <small className="text-secondary d-block">
                Saldo atual total
              </small>

              <strong
                className={
                  saldoTotal >= 0
                    ? "text-success"
                    : "text-danger"
                }
              >
                {moeda(saldoTotal)}
              </strong>
            </div>

            <button
              type="button"
              className="btn btn-outline-primary"
              onClick={() =>
                abrirTransferencia()
              }
              disabled={
                contas.length < 2
              }
            >
              <ArrowRightLeft
                size={18}
                className="me-2"
              />
              Transferir
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                abrirConta()
              }
            >
              <Plus
                size={18}
                className="me-2"
              />
              Nova conta
            </button>
          </div>
        </div>

        <div className="alert alert-light border rounded-4 shadow-sm">
          <strong>
            Regra do saldo:
          </strong>{" "}
          cadastrar uma conta, despesa ou
          receita não altera o banco. O saldo
          só muda quando o lançamento é
          efetivamente pago ou recebido e uma
          conta é selecionada.
        </div>

        <div className="row g-3">
          {contas.map((conta) => {
            const saldo = Number(
              saldos[conta.id] || 0,
            );

            return (
              <div
                className="col-12 col-md-6 col-xl-4"
                key={conta.id}
              >
                <div
                  role="button"
                  tabIndex={0}
                  className="card border-0 shadow-sm h-100 rounded-4 card-conta"
                  onClick={() =>
                    abrirExtrato(conta)
                  }
                  onKeyDown={(evento) => {
                    if (
                      evento.key ===
                        "Enter" ||
                      evento.key === " "
                    ) {
                      abrirExtrato(
                        conta,
                      );
                    }
                  }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start">
                      <div
                        className="d-flex align-items-center justify-content-center"
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 15,
                          background:
                            "rgba(37,99,235,.10)",
                        }}
                      >
                        <WalletCards
                          size={26}
                          className="text-primary"
                        />
                      </div>

                      <div>
                        <button
                          type="button"
                          className="btn btn-sm btn-light me-2"
                          onClick={(
                            evento,
                          ) => {
                            evento.stopPropagation();
                            abrirConta(
                              conta,
                            );
                          }}
                          title="Editar dados da conta"
                        >
                          <Edit3
                            size={16}
                          />
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={(
                            evento,
                          ) =>
                            excluirConta(
                              conta,
                              evento,
                            )
                          }
                          title="Excluir conta"
                        >
                          <Trash2
                            size={16}
                          />
                        </button>
                      </div>
                    </div>

                    <h5 className="fw-bold mt-3 mb-1">
                      {conta.nome}
                    </h5>

                    <div className="text-secondary">
                      {conta.banco ||
                        "Sem banco"}
                    </div>

                    <hr />

                    <small className="text-secondary">
                      Saldo atual
                    </small>

                    <h3
                      className={
                        saldo >= 0
                          ? "text-success"
                          : "text-danger"
                      }
                    >
                      {moeda(saldo)}
                    </h3>

                    <small className="text-secondary d-block">
                      Saldo inicial:{" "}
                      {moeda(
                        Number(
                          conta.saldoInicial ||
                            0,
                        ),
                      )}
                    </small>

                    <div className="d-grid gap-2 mt-3">
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={(
                          evento,
                        ) =>
                          abrirAjuste(
                            conta,
                            evento,
                          )
                        }
                      >
                        <PencilLine
                          size={17}
                          className="me-2"
                        />
                        Editar saldo atual
                      </button>

                      <button
                        type="button"
                        className="btn btn-outline-primary"
                        onClick={(
                          evento,
                        ) =>
                          abrirTransferencia(
                            conta.id,
                            evento,
                          )
                        }
                        disabled={
                          contas.length <
                          2
                        }
                      >
                        <ArrowRightLeft
                          size={17}
                          className="me-2"
                        />
                        Transferir desta conta
                      </button>
                    </div>

                    <small className="text-primary d-block text-center mt-3">
                      Clique no card para ver
                      o extrato
                    </small>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!contas.length && (
          <div className="bg-white shadow-sm rounded-4 text-center p-5">
            <WalletCards
              size={45}
              className="text-secondary mb-3"
            />

            <h5>
              Nenhuma conta cadastrada
            </h5>
          </div>
        )}

        <div className="card border-0 shadow-sm rounded-4 mt-4">
          <div className="card-body p-4">
            <div className="d-flex align-items-center gap-2 mb-3">
              <History
                size={21}
                className="text-primary"
              />

              <h5 className="fw-bold mb-0">
                Histórico de transferências
              </h5>
            </div>

            {transferencias.length ===
            0 ? (
              <div className="text-center text-secondary py-4">
                Nenhuma transferência
                realizada.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Origem</th>
                      <th />
                      <th>Destino</th>
                      <th>Descrição</th>
                      <th className="text-end">
                        Valor
                      </th>
                      <th className="text-end">
                        Ações
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {transferencias.map(
                      (transferencia) => (
                        <tr
                          key={
                            transferencia.id
                          }
                        >
                          <td>
                            {formatarData(
                              dataMovimentacao(
                                transferencia,
                              ),
                            )}
                          </td>

                          <td className="fw-semibold">
                            {transferencia.contaOrigemNome ||
                              "Conta de origem"}
                          </td>

                          <td className="text-center">
                            <ArrowRightLeft
                              size={17}
                              className="text-primary"
                            />
                          </td>

                          <td className="fw-semibold">
                            {transferencia.contaDestinoNome ||
                              "Conta de destino"}
                          </td>

                          <td>
                            <span className="d-block">
                              {transferencia.descricao ||
                                "Transferência entre contas"}
                            </span>

                            {transferencia.observacao && (
                              <small className="text-secondary">
                                {
                                  transferencia.observacao
                                }
                              </small>
                            )}
                          </td>

                          <td className="text-end fw-bold text-primary">
                            {moeda(
                              Number(
                                transferencia.valor ||
                                  0,
                              ),
                            )}
                          </td>

                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                excluirTransferencia(
                                  transferencia,
                                )
                              }
                            >
                              <Trash2
                                size={16}
                              />
                            </button>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {contaExtrato && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{
            background:
              "rgba(15,23,42,.68)",
            zIndex: 2300,
          }}
          onMouseDown={(evento) => {
            if (
              evento.target ===
              evento.currentTarget
            ) {
              fecharExtrato();
            }
          }}
        >
          <div
            className="bg-white shadow-lg rounded-4 w-100"
            style={{
              maxWidth: 1050,
              maxHeight: "94vh",
              overflowY: "auto",
            }}
          >
            <div className="p-4 border-bottom d-flex justify-content-between align-items-start gap-3">
              <div>
                <h4 className="fw-bold mb-1">
                  Movimentações —{" "}
                  {contaExtrato.nome}
                </h4>

                <p className="text-secondary mb-0">
                  Saldo atual:{" "}
                  <strong
                    className={
                      Number(
                        saldos[
                          contaExtrato.id
                        ] || 0,
                      ) >= 0
                        ? "text-success"
                        : "text-danger"
                    }
                  >
                    {moeda(
                      Number(
                        saldos[
                          contaExtrato.id
                        ] || 0,
                      ),
                    )}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                className="btn btn-light"
                onClick={fecharExtrato}
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4">
              <div className="row g-3 mb-4">
                <div className="col-md-4">
                  <label className="form-label fw-semibold">
                    Mês
                  </label>

                  <input
                    type="month"
                    className="form-control"
                    value={mesExtrato}
                    onChange={(evento) =>
                      setMesExtrato(
                        evento.target.value,
                      )
                    }
                  />
                </div>

                <div className="col-md-8">
                  <label className="form-label fw-semibold">
                    Buscar
                  </label>

                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <Search
                        size={17}
                      />
                    </span>

                    <input
                      className="form-control"
                      placeholder="Descrição, valor, conta, cartão ou tipo"
                      value={
                        buscaExtrato
                      }
                      onChange={(evento) =>
                        setBuscaExtrato(
                          evento.target.value,
                        )
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-md-4">
                  <div className="border rounded-4 p-3 h-100">
                    <small className="text-secondary">
                      Entradas do mês
                    </small>

                    <h4 className="text-success fw-bold mb-0 mt-1">
                      {moeda(
                        resumoExtrato.entradas,
                      )}
                    </h4>
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="border rounded-4 p-3 h-100">
                    <small className="text-secondary">
                      Saídas do mês
                    </small>

                    <h4 className="text-danger fw-bold mb-0 mt-1">
                      {moeda(
                        resumoExtrato.saidas,
                      )}
                    </h4>
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="border rounded-4 p-3 h-100">
                    <small className="text-secondary">
                      Resultado do mês
                    </small>

                    <h4
                      className={`fw-bold mb-0 mt-1 ${
                        resumoExtrato.entradas -
                          resumoExtrato.saidas >=
                        0
                          ? "text-success"
                          : "text-danger"
                      }`}
                    >
                      {moeda(
                        resumoExtrato.entradas -
                          resumoExtrato.saidas,
                      )}
                    </h4>
                  </div>
                </div>
              </div>

              {itensExtrato.length ===
              0 ? (
                <div className="text-center text-secondary py-5">
                  <CalendarDays
                    size={40}
                    className="mb-3"
                  />

                  <p className="mb-0">
                    Nenhuma movimentação
                    encontrada neste mês.
                  </p>
                </div>
              ) : (
                <div className="d-grid gap-3">
                  {itensExtrato.map(
                    (item) => {
                      const entrada =
                        item.valorAssinado >
                        0;

                      const transferencia =
                        item.tipo.startsWith(
                          "transferencia",
                        );

                      return (
                        <div
                          key={`${item.movimentacao.id}-${item.tipo}`}
                          className="border rounded-4 p-3"
                          style={{
                            borderLeft: `5px solid ${
                              entrada
                                ? "#16a34a"
                                : "#dc2626"
                            }`,
                          }}
                        >
                          <div className="d-flex flex-column flex-md-row justify-content-between gap-3">
                            <div className="d-flex gap-3">
                              <div
                                className="d-flex align-items-center justify-content-center flex-shrink-0"
                                style={{
                                  width: 42,
                                  height: 42,
                                  borderRadius:
                                    13,
                                  background:
                                    entrada
                                      ? "#dcfce7"
                                      : "#fee2e2",
                                }}
                              >
                                {entrada ? (
                                  <ArrowDownLeft
                                    size={
                                      21
                                    }
                                    className="text-success"
                                  />
                                ) : (
                                  <ArrowUpRight
                                    size={
                                      21
                                    }
                                    className="text-danger"
                                  />
                                )}
                              </div>

                              <div>
                                <div className="d-flex flex-wrap align-items-center gap-2">
                                  <strong>
                                    {
                                      item.descricao
                                    }
                                  </strong>

                                  <span
                                    className={`badge ${
                                      entrada
                                        ? "text-bg-success"
                                        : "text-bg-danger"
                                    }`}
                                  >
                                    {tituloTipoMovimentacao(
                                      item,
                                    )}
                                  </span>
                                </div>

                                <small className="text-secondary d-block mt-1">
                                  {formatarData(
                                    item.data,
                                  )}
                                </small>

                                {transferencia && (
                                  <small className="text-secondary d-block mt-1">
                                    {item.tipo ===
                                    "transferencia_saida"
                                      ? `Destino: ${
                                          item
                                            .movimentacao
                                            .contaDestinoNome ||
                                          "Não informado"
                                        }`
                                      : `Origem: ${
                                          item
                                            .movimentacao
                                            .contaOrigemNome ||
                                          "Não informada"
                                        }`}
                                  </small>
                                )}

                                {item
                                  .movimentacao
                                  .cartaoNome && (
                                  <small className="text-secondary d-block mt-1">
                                    Cartão:{" "}
                                    {
                                      item
                                        .movimentacao
                                        .cartaoNome
                                    }
                                  </small>
                                )}

                                {item
                                  .movimentacao
                                  .observacao && (
                                  <small className="text-secondary d-block mt-1">
                                    {
                                      item
                                        .movimentacao
                                        .observacao
                                    }
                                  </small>
                                )}
                              </div>
                            </div>

                            <strong
                              className={
                                entrada
                                  ? "text-success fs-5"
                                  : "text-danger fs-5"
                              }
                            >
                              {entrada
                                ? "+"
                                : "-"}
                              {moeda(
                                Math.abs(
                                  item.valorAssinado,
                                ),
                              )}
                            </strong>
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {contaAjuste && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{
            background:
              "rgba(15,23,42,.68)",
            zIndex: 2400,
          }}
          onMouseDown={(evento) => {
            if (
              evento.target ===
                evento.currentTarget &&
              !salvando
            ) {
              fecharAjuste();
            }
          }}
        >
          <form
            className="bg-white shadow-lg rounded-4 w-100"
            style={{
              maxWidth: 620,
            }}
            onSubmit={
              salvarAjusteSaldo
            }
          >
            <div className="p-4 border-bottom d-flex justify-content-between">
              <div>
                <h4 className="fw-bold mb-1">
                  Editar saldo atual
                </h4>

                <p className="text-secondary mb-0">
                  {contaAjuste.nome}
                </p>
              </div>

              <button
                type="button"
                className="btn btn-light"
                onClick={fecharAjuste}
                disabled={salvando}
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4">
              {erroAjuste && (
                <div className="alert alert-danger">
                  {erroAjuste}
                </div>
              )}

              <div className="alert alert-warning">
                O saldo inicial não será
                apagado. A diferença será
                registrada como uma
                movimentação de ajuste no
                extrato.
              </div>

              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Saldo atual
                  </label>

                  <input
                    className="form-control"
                    value={moeda(
                      Number(
                        saldos[
                          contaAjuste.id
                        ] || 0,
                      ),
                    )}
                    disabled
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Novo saldo
                  </label>

                  <input
                    type="number"
                    step="0.01"
                    className="form-control"
                    value={novoSaldo}
                    onChange={(evento) =>
                      setNovoSaldo(
                        Number(
                          evento.target
                            .value,
                        ),
                      )
                    }
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Data do ajuste
                  </label>

                  <input
                    type="date"
                    className="form-control"
                    value={dataAjuste}
                    onChange={(evento) =>
                      setDataAjuste(
                        evento.target.value,
                      )
                    }
                    required
                  />
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Motivo
                  </label>

                  <textarea
                    className="form-control"
                    rows={3}
                    value={motivoAjuste}
                    onChange={(evento) =>
                      setMotivoAjuste(
                        evento.target.value,
                      )
                    }
                    placeholder="Ex.: correção após conferência do extrato bancário"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-top d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-light"
                onClick={fecharAjuste}
                disabled={salvando}
              >
                Cancelar
              </button>

              <button
                className="btn btn-primary"
                disabled={salvando}
              >
                {salvando
                  ? "Salvando..."
                  : "Registrar ajuste"}
              </button>
            </div>
          </form>
        </div>
      )}

      {modalContaAberta && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{
            background:
              "rgba(15,23,42,.65)",
            zIndex: 2000,
          }}
          onMouseDown={(evento) => {
            if (
              evento.target ===
                evento.currentTarget &&
              !salvando
            ) {
              fecharConta();
            }
          }}
        >
          <form
            className="bg-white shadow-lg w-100 rounded-4"
            style={{ maxWidth: 560 }}
            onSubmit={salvarConta}
          >
            <div className="p-4 border-bottom d-flex justify-content-between">
              <h4 className="fw-bold mb-0">
                {editando
                  ? "Editar conta"
                  : "Nova conta"}
              </h4>

              <button
                type="button"
                className="btn btn-light"
                onClick={fecharConta}
                disabled={salvando}
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4 row g-3">
              <div className="col-12">
                <label className="form-label">
                  Nome
                </label>

                <input
                  className="form-control"
                  value={nome}
                  onChange={(evento) =>
                    setNome(
                      evento.target.value,
                    )
                  }
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">
                  Banco
                </label>

                <input
                  className="form-control"
                  value={banco}
                  onChange={(evento) =>
                    setBanco(
                      evento.target.value,
                    )
                  }
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">
                  Tipo
                </label>

                <select
                  className="form-select"
                  value={tipo}
                  onChange={(evento) =>
                    setTipo(
                      evento.target
                        .value as typeof tipo,
                    )
                  }
                >
                  <option value="corrente">
                    Conta corrente
                  </option>

                  <option value="poupanca">
                    Poupança
                  </option>

                  <option value="carteira">
                    Carteira
                  </option>

                  <option value="investimento">
                    Investimento
                  </option>
                </select>
              </div>

              <div className="col-12">
                <label className="form-label">
                  Saldo inicial
                </label>

                <input
                  type="number"
                  step="0.01"
                  className="form-control"
                  value={saldoInicial}
                  onChange={(evento) =>
                    setSaldoInicial(
                      Number(
                        evento.target.value,
                      ),
                    )
                  }
                />

                {editando && (
                  <small className="text-secondary">
                    Para corrigir o saldo atual,
                    utilize o botão “Editar saldo
                    atual” no card.
                  </small>
                )}
              </div>
            </div>

            <div className="p-4 border-top text-end">
              <button
                className="btn btn-primary"
                disabled={salvando}
              >
                {salvando
                  ? "Salvando..."
                  : "Salvar conta"}
              </button>
            </div>
          </form>
        </div>
      )}

      {modalTransferenciaAberta && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{
            background:
              "rgba(15,23,42,.65)",
            zIndex: 2100,
          }}
          onMouseDown={(evento) => {
            if (
              evento.target ===
                evento.currentTarget &&
              !salvando
            ) {
              fecharTransferencia();
            }
          }}
        >
          <form
            className="bg-white shadow-lg w-100 rounded-4"
            style={{
              maxWidth: 720,
              maxHeight: "94vh",
              overflowY: "auto",
            }}
            onSubmit={
              salvarTransferencia
            }
          >
            <div className="p-4 border-bottom d-flex justify-content-between align-items-center">
              <div>
                <h4 className="fw-bold mb-1">
                  Transferência entre
                  contas
                </h4>

                <p className="text-secondary mb-0">
                  O valor sairá da conta de
                  origem e entrará na conta
                  de destino.
                </p>
              </div>

              <button
                type="button"
                className="btn btn-light"
                onClick={
                  fecharTransferencia
                }
                disabled={salvando}
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4">
              {erroTransferencia && (
                <div className="alert alert-danger">
                  {erroTransferencia}
                </div>
              )}

              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Conta de origem
                  </label>

                  <select
                    className="form-select"
                    value={contaOrigemId}
                    onChange={(evento) => {
                      setContaOrigemId(
                        evento.target.value,
                      );

                      if (
                        evento.target
                          .value ===
                        contaDestinoId
                      ) {
                        setContaDestinoId(
                          "",
                        );
                      }
                    }}
                    required
                  >
                    <option value="">
                      Selecione
                    </option>

                    {contas.map(
                      (conta) => (
                        <option
                          key={conta.id}
                          value={conta.id}
                        >
                          {conta.nome} —{" "}
                          {moeda(
                            Number(
                              saldos[
                                conta.id
                              ] || 0,
                            ),
                          )}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Conta de destino
                  </label>

                  <select
                    className="form-select"
                    value={contaDestinoId}
                    onChange={(evento) =>
                      setContaDestinoId(
                        evento.target.value,
                      )
                    }
                    required
                  >
                    <option value="">
                      Selecione
                    </option>

                    {contas
                      .filter(
                        (conta) =>
                          conta.id !==
                          contaOrigemId,
                      )
                      .map((conta) => (
                        <option
                          key={conta.id}
                          value={conta.id}
                        >
                          {conta.nome} —{" "}
                          {moeda(
                            Number(
                              saldos[
                                conta.id
                              ] || 0,
                            ),
                          )}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Valor
                  </label>

                  <input
                    type="number"
                    min="0.01"
                    max={
                      saldoOrigem > 0
                        ? saldoOrigem
                        : undefined
                    }
                    step="0.01"
                    className="form-control"
                    value={
                      valorTransferencia ||
                      ""
                    }
                    onChange={(evento) =>
                      setValorTransferencia(
                        Number(
                          evento.target
                            .value,
                        ),
                      )
                    }
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Data
                  </label>

                  <input
                    type="date"
                    className="form-control"
                    value={
                      dataTransferencia
                    }
                    onChange={(evento) =>
                      setDataTransferencia(
                        evento.target.value,
                      )
                    }
                    required
                  />
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Descrição
                  </label>

                  <input
                    className="form-control"
                    value={
                      descricaoTransferencia
                    }
                    onChange={(evento) =>
                      setDescricaoTransferencia(
                        evento.target.value,
                      )
                    }
                  />
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Observação
                  </label>

                  <textarea
                    className="form-control"
                    rows={3}
                    value={
                      observacaoTransferencia
                    }
                    onChange={(evento) =>
                      setObservacaoTransferencia(
                        evento.target.value,
                      )
                    }
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-top d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-light"
                onClick={
                  fecharTransferencia
                }
                disabled={salvando}
              >
                Cancelar
              </button>

              <button
                className="btn btn-primary"
                disabled={
                  salvando ||
                  contas.length < 2
                }
              >
                <ArrowRightLeft
                  size={17}
                  className="me-2"
                />

                {salvando
                  ? "Transferindo..."
                  : "Confirmar transferência"}
              </button>
            </div>
          </form>
        </div>
      )}

      <style jsx global>{`
        .card-conta {
          cursor: pointer;
          transition:
            transform 0.18s ease,
            box-shadow 0.18s ease;
        }

        .card-conta:hover {
          transform: translateY(-3px);
          box-shadow:
            0 18px 38px
            rgba(15, 23, 42, 0.12) !important;
        }
      `}</style>
    </LayoutApp>
  );
}