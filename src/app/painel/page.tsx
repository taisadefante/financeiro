"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CircleDollarSign,
  CreditCard,
  MapPin,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

type Compromisso = {
  id: string;
  titulo: string;
  descricao?: string;
  data: string;
  hora?: string;
  local?: string;
  status?: string;
};

type Cartao = {
  id: string;
  nome?: string;
  vencimento?: number;
  fechamento?: number;
  ativo?: boolean;
};

type Lancamento = {
  id: string;
  descricao?: string;
  valor?: number;
  valorOriginal?: number;
  valorPagoAcumulado?: number;
  tipo?: string;

  data?: string;
  vencimento?: string;
  dataVencimento?: string;

  competencia?: string;
  competenciaFatura?: string;
  faturaMes?: string;
  mes?: string;

  cartaoId?: string;
  cartaoNome?: string;
  cartao?: {
    id?: string;
    nome?: string;
  };

  contaId?: string;
  contaNome?: string;
  categoriaId?: string;
  categoriaNome?: string;
  formaPagamento?: string;
  ultimaFormaPagamento?: string;
  ultimaContaPagamentoNome?: string;

  dataPagamento?: string;
  ultimoPagamentoEm?: string;
  observacao?: string;

  pago?: boolean;
  status?: string;

  partePaga?: boolean;
  pagamentoParcial?: boolean;
  lancamentoOrigemId?: string;

  parcelaAtual?: number;
  numeroParcela?: number;
  totalParcelas?: number;
  parcelas?: number;
};

type Evento = {
  id: string;
  tipo: "compromisso" | "pagamento" | "fatura" | "receita";
  titulo: string;
  data: string;
  hora?: string;
  detalhe?: string;
  descricao?: string;
  local?: string;

  valor?: number;
  valorOriginal?: number;
  valorPago?: number;
  saldo?: number;

  pago?: boolean;
  statusPagamento?: "pago" | "parcial" | "aberto";
  dataPagamento?: string;

  categoriaNome?: string;
  contaNome?: string;
  formaPagamento?: string;
  cartaoNome?: string;
  competencia?: string;
  parcela?: string;
  observacao?: string;

  quantidadeItens?: number;
  itensFatura?: Array<{
    id: string;
    descricao: string;
    categoriaNome?: string;
    valor: number;
    parcela?: string;
    pago: boolean;
  }>;
};

const meses = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const semana = [
  "Dom",
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
];

function iso(data: Date) {
  return `${data.getFullYear()}-${String(
    data.getMonth() + 1,
  ).padStart(2, "0")}-${String(
    data.getDate(),
  ).padStart(2, "0")}`;
}

function dataBr(data: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(data)
  ) {
    return data;
  }

  const [ano, mes, dia] =
    data.split("-");

  return `${dia}/${mes}/${ano}`;
}

function moeda(valor: number) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(valor || 0);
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

function ehReceita(
  lancamento: Lancamento,
) {
  const tipo = normalizar(
    lancamento.tipo,
  );

  return [
    "receita",
    "entrada",
    "credito",
  ].includes(tipo);
}

function ehLancamentoCartao(
  lancamento: Lancamento,
) {
  const tipo = normalizar(
    lancamento.tipo,
  );

  return Boolean(
    lancamento.cartaoId ||
      lancamento.cartao?.id ||
      tipo === "cartao",
  );
}

function obterCartaoId(
  lancamento: Lancamento,
) {
  return (
    lancamento.cartaoId ||
    lancamento.cartao?.id ||
    ""
  );
}

function obterCompetencia(
  lancamento: Lancamento,
) {
  const campos = [
    lancamento.competenciaFatura,
    lancamento.faturaMes,
    lancamento.competencia,
    lancamento.mes,
  ];

  for (const campo of campos) {
    if (
      typeof campo === "string" &&
      /^\d{4}-\d{2}$/.test(campo)
    ) {
      return campo;
    }
  }

  if (
    typeof lancamento.data ===
      "string" &&
    /^\d{4}-\d{2}-\d{2}/.test(
      lancamento.data,
    )
  ) {
    return lancamento.data.slice(
      0,
      7,
    );
  }

  return "";
}

function obterDataVencimento(
  lancamento: Lancamento,
) {
  const candidatos = [
    lancamento.dataVencimento,
    lancamento.vencimento,
    lancamento.data,
  ];

  for (const data of candidatos) {
    if (
      typeof data === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(
        data,
      )
    ) {
      return data;
    }
  }

  return "";
}

function montarDataVencimentoFatura(
  competencia: string,
  diaVencimento: number,
) {
  if (
    !/^\d{4}-\d{2}$/.test(
      competencia,
    )
  ) {
    return "";
  }

  const [ano, mes] = competencia
    .split("-")
    .map(Number);

  const ultimoDia = new Date(
    ano,
    mes,
    0,
  ).getDate();

  const dia = Math.min(
    Math.max(
      1,
      Number(diaVencimento || 1),
    ),
    ultimoDia,
  );

  return `${ano}-${String(
    mes,
  ).padStart(2, "0")}-${String(
    dia,
  ).padStart(2, "0")}`;
}

function valorDoLancamento(
  lancamento: Lancamento,
) {
  return Math.abs(
    Number(
      lancamento.valorOriginal ??
        lancamento.valor ??
        0,
    ),
  );
}

function estaPago(
  lancamento: Lancamento,
) {
  const status = normalizar(
    lancamento.status,
  );

  return Boolean(
    lancamento.pago ||
      status === "pago" ||
      status === "quitado",
  );
}

function valorOriginalLancamento(
  lancamento: Lancamento,
) {
  return Math.abs(
    Number(
      lancamento.valorOriginal ??
        lancamento.valor ??
        0,
    ),
  );
}

function valorPagoLancamento(
  lancamento: Lancamento,
) {
  const original =
    valorOriginalLancamento(
      lancamento,
    );

  if (estaPago(lancamento)) {
    return original;
  }

  return Math.max(
    0,
    Number(
      lancamento.valorPagoAcumulado ||
        0,
    ),
  );
}

function saldoLancamento(
  lancamento: Lancamento,
) {
  if (estaPago(lancamento)) {
    return 0;
  }

  const valorAtual = Number(
    lancamento.valor,
  );

  if (
    Number.isFinite(valorAtual) &&
    valorAtual >= 0
  ) {
    return Math.abs(valorAtual);
  }

  return Math.max(
    0,
    valorOriginalLancamento(
      lancamento,
    ) -
      valorPagoLancamento(
        lancamento,
      ),
  );
}

function statusPagamentoLancamento(
  lancamento: Lancamento,
): "pago" | "parcial" | "aberto" {
  if (estaPago(lancamento)) {
    return "pago";
  }

  if (
    lancamento.pagamentoParcial ||
    valorPagoLancamento(lancamento) >
      0
  ) {
    return "parcial";
  }

  return "aberto";
}

function nomeFormaPagamento(
  forma?: string,
) {
  const nomes: Record<
    string,
    string
  > = {
    conta_corrente:
      "Conta corrente",
    pix: "PIX",
    dinheiro: "Dinheiro",
    boleto: "Boleto",
    cartao: "Cartão",
  };

  return forma
    ? nomes[forma] || forma
    : "";
}

function formatarCompetencia(
  competencia?: string,
) {
  if (
    !competencia ||
    !/^\d{4}-\d{2}$/.test(
      competencia,
    )
  ) {
    return "";
  }

  const [ano, mes] =
    competencia.split("-");

  return `${mes}/${ano}`;
}

export default function PainelPage() {
  const { user } = useAuth();

  const agora = new Date();

  const [ano, setAno] = useState(
    agora.getFullYear(),
  );

  const [mes, setMes] = useState(
    agora.getMonth(),
  );

  const [
    selecionada,
    setSelecionada,
  ] = useState(iso(agora));

  const [
    compromissos,
    setCompromissos,
  ] = useState<Compromisso[]>([]);

  const [
    lancamentos,
    setLancamentos,
  ] = useState<Lancamento[]>([]);

  const [cartoes, setCartoes] =
    useState<Cartao[]>([]);

  useEffect(() => {
    if (!user) {
      setCompromissos([]);
      setLancamentos([]);
      setCartoes([]);
      return;
    }

    const filtro = where(
      "userId",
      "==",
      user.uid,
    );

    const unsubscribeCompromissos =
      onSnapshot(
        query(
          collection(
            db,
            "compromissos",
          ),
          filtro,
        ),
        (snapshot) => {
          setCompromissos(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as Compromisso[],
          );
        },
      );

    const unsubscribeLancamentos =
      onSnapshot(
        query(
          collection(
            db,
            "lancamentos",
          ),
          filtro,
        ),
        (snapshot) => {
          setLancamentos(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as Lancamento[],
          );
        },
      );

    const unsubscribeCartoes =
      onSnapshot(
        query(
          collection(db, "cartoes"),
          filtro,
        ),
        (snapshot) => {
          setCartoes(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as Cartao[],
          );
        },
      );

    return () => {
      unsubscribeCompromissos();
      unsubscribeLancamentos();
      unsubscribeCartoes();
    };
  }, [user]);

  const eventos =
    useMemo<Evento[]>(() => {
      const agenda: Evento[] =
        compromissos
          .filter(
            (compromisso) =>
              compromisso.data &&
              normalizar(
                compromisso.status,
              ) !== "cancelado",
          )
          .map((compromisso) => ({
            id: compromisso.id,
            tipo: "compromisso" as const,
            titulo:
              compromisso.titulo ||
              "Compromisso",
            data: compromisso.data,
            hora: compromisso.hora,
            detalhe:
              compromisso.local ||
              compromisso.descricao,
            descricao:
              compromisso.descricao,
            local: compromisso.local,
          }));

      /*
       * Despesas comuns:
       * somente uma ocorrência na data do vencimento.
       *
       * partePaga representa um registro auxiliar criado
       * durante um pagamento parcial e não deve virar
       * outro evento no calendário.
       */
      const pagamentosComuns: Evento[] =
        lancamentos
          .filter(
            (lancamento) =>
              !ehReceita(lancamento) &&
              !ehLancamentoCartao(
                lancamento,
              ) &&
              !lancamento.partePaga,
          )
          .map((lancamento) => ({
            id: lancamento.id,
            tipo: "pagamento" as const,
            titulo:
              lancamento.descricao ||
              "Pagamento",
            data:
              obterDataVencimento(
                lancamento,
              ),
            valor:
              valorOriginalLancamento(
                lancamento,
              ),
            valorOriginal:
              valorOriginalLancamento(
                lancamento,
              ),
            valorPago:
              valorPagoLancamento(
                lancamento,
              ),
            saldo:
              saldoLancamento(
                lancamento,
              ),
            detalhe:
              lancamento.categoriaNome ||
              lancamento.contaNome,
            pago: estaPago(lancamento),
            statusPagamento:
              statusPagamentoLancamento(
                lancamento,
              ),
            dataPagamento:
              lancamento.dataPagamento ||
              lancamento.ultimoPagamentoEm,
            categoriaNome:
              lancamento.categoriaNome,
            contaNome:
              lancamento.contaNome ||
              lancamento.ultimaContaPagamentoNome,
            formaPagamento:
              nomeFormaPagamento(
                lancamento.formaPagamento ||
                  lancamento.ultimaFormaPagamento,
              ),
            observacao:
              lancamento.observacao,
          }))
          .filter(
            (evento) =>
              Boolean(evento.data),
          );

      /*
       * Receitas:
       * são exibidas separadamente, em verde, usando
       * dataVencimento, vencimento ou data do lançamento.
       * Registros auxiliares de pagamentos parciais não entram.
       */
      const receitas: Evento[] =
        lancamentos
          .filter(
            (lancamento) =>
              ehReceita(lancamento) &&
              !lancamento.partePaga,
          )
          .map((lancamento) => ({
            id: lancamento.id,
            tipo: "receita" as const,
            titulo:
              lancamento.descricao ||
              "Receita",
            data:
              obterDataVencimento(
                lancamento,
              ),
            valor:
              valorOriginalLancamento(
                lancamento,
              ),
            valorOriginal:
              valorOriginalLancamento(
                lancamento,
              ),
            valorPago:
              valorPagoLancamento(
                lancamento,
              ),
            saldo:
              saldoLancamento(
                lancamento,
              ),
            detalhe:
              lancamento.categoriaNome ||
              lancamento.contaNome ||
              "Receita",
            pago: estaPago(lancamento),
            statusPagamento:
              statusPagamentoLancamento(
                lancamento,
              ),
            dataPagamento:
              lancamento.dataPagamento ||
              lancamento.ultimoPagamentoEm,
            categoriaNome:
              lancamento.categoriaNome,
            contaNome:
              lancamento.contaNome ||
              lancamento.ultimaContaPagamentoNome,
            formaPagamento:
              nomeFormaPagamento(
                lancamento.formaPagamento ||
                  lancamento.ultimaFormaPagamento,
              ),
            observacao:
              lancamento.observacao,
          }))
          .filter(
            (evento) =>
              Boolean(evento.data),
          );

      /*
       * Cartões:
       * cada compra individual é agrupada por
       * cartão + competência.
       *
       * O calendário recebe somente uma fatura,
       * na data de vencimento cadastrada no cartão.
       */
      const mapaFaturas = new Map<
        string,
        {
          id: string;
          cartaoNome: string;
          competencia: string;
          vencimento: number;
          valor: number;
          quantidadeItens: number;
          todosPagos: boolean;
          valorPago: number;
          itens: Array<{
            id: string;
            descricao: string;
            categoriaNome?: string;
            valor: number;
            parcela?: string;
            pago: boolean;
          }>;
        }
      >();

      const mapaCartoes = new Map(
        cartoes.map((cartao) => [
          cartao.id,
          cartao,
        ]),
      );

      lancamentos
        .filter(
          (lancamento) =>
            ehLancamentoCartao(
              lancamento,
            ) &&
            !ehReceita(lancamento) &&
            !lancamento.partePaga,
        )
        .forEach((lancamento) => {
          const cartaoId =
            obterCartaoId(lancamento);

          const cartao =
            mapaCartoes.get(cartaoId);

          /*
           * Só exibe faturas de cartões que
           * ainda existem na coleção cartoes.
           */
          if (!cartao) return;

          const competencia =
            obterCompetencia(
              lancamento,
            );

          if (!competencia) return;

          const chave = `${cartaoId}_${competencia}`;

          const atual =
            mapaFaturas.get(chave) || {
              id: chave,
              cartaoNome:
                cartao.nome ||
                lancamento.cartaoNome ||
                "Cartão",
              competencia,
              vencimento: Number(
                cartao.vencimento || 1,
              ),
              valor: 0,
              quantidadeItens: 0,
              todosPagos: true,
              valorPago: 0,
              itens: [],
            };

          atual.valor +=
            valorDoLancamento(
              lancamento,
            );

          atual.quantidadeItens += 1;

          atual.valorPago +=
            valorPagoLancamento(
              lancamento,
            );

          atual.todosPagos =
            atual.todosPagos &&
            estaPago(lancamento);

          const parcelaAtual = Number(
            lancamento.parcelaAtual ||
              lancamento.numeroParcela ||
              0,
          );

          const totalParcelas = Number(
            lancamento.totalParcelas ||
              lancamento.parcelas ||
              0,
          );

          atual.itens.push({
            id: lancamento.id,
            descricao:
              lancamento.descricao ||
              "Compra no cartão",
            categoriaNome:
              lancamento.categoriaNome,
            valor:
              valorOriginalLancamento(
                lancamento,
              ),
            parcela:
              parcelaAtual &&
              totalParcelas
                ? `${parcelaAtual}/${totalParcelas}`
                : undefined,
            pago:
              estaPago(lancamento),
          });

          mapaFaturas.set(
            chave,
            atual,
          );
        });

      const faturas: Evento[] = [
        ...mapaFaturas.values(),
      ]
        .map((fatura) => ({
          id: fatura.id,
          tipo: "fatura" as const,
          titulo: `Fatura ${fatura.cartaoNome}`,
          data:
            montarDataVencimentoFatura(
              fatura.competencia,
              fatura.vencimento,
            ),
          valor: fatura.valor,
          valorOriginal:
            fatura.valor,
          valorPago:
            fatura.valorPago,
          saldo: Math.max(
            0,
            fatura.valor -
              fatura.valorPago,
          ),
          detalhe: `${fatura.quantidadeItens} ${
            fatura.quantidadeItens === 1
              ? "lançamento"
              : "lançamentos"
          } na fatura`,
          quantidadeItens:
            fatura.quantidadeItens,
          pago: fatura.todosPagos,
          statusPagamento:
            fatura.todosPagos
              ? "pago"
              : fatura.valorPago > 0
                ? "parcial"
                : "aberto",
          cartaoNome:
            fatura.cartaoNome,
          competencia:
            fatura.competencia,
          itensFatura:
            fatura.itens,
        }))
        .filter(
          (evento) =>
            Boolean(evento.data),
        );

      return [
        ...agenda,
        ...receitas,
        ...pagamentosComuns,
        ...faturas,
      ].sort((a, b) => {
        if (a.data !== b.data) {
          return a.data.localeCompare(
            b.data,
          );
        }

        return String(
          a.hora || "",
        ).localeCompare(
          String(b.hora || ""),
        );
      });
    }, [
      compromissos,
      lancamentos,
      cartoes,
    ]);

  const mapa = useMemo(() => {
    const resultado =
      new Map<string, Evento[]>();

    eventos.forEach((evento) => {
      resultado.set(evento.data, [
        ...(resultado.get(
          evento.data,
        ) || []),
        evento,
      ]);
    });

    return resultado;
  }, [eventos]);

  const dias = useMemo(() => {
    const primeiro = new Date(
      ano,
      mes,
      1,
    );

    const ultimo = new Date(
      ano,
      mes + 1,
      0,
    );

    const inicio = new Date(
      ano,
      mes,
      1 - primeiro.getDay(),
    );

    const fim = new Date(
      ano,
      mes,
      ultimo.getDate() +
        (6 - ultimo.getDay()),
    );

    const lista: Date[] = [];
    const cursor = new Date(inicio);

    while (cursor <= fim) {
      lista.push(new Date(cursor));
      cursor.setDate(
        cursor.getDate() + 1,
      );
    }

    return lista;
  }, [ano, mes]);

  const eventosDia =
    mapa.get(selecionada) || [];

  const prefixo = `${ano}-${String(
    mes + 1,
  ).padStart(2, "0")}`;

  const eventosMes = eventos.filter(
    (evento) =>
      evento.data.startsWith(prefixo),
  );

  const qtdCompromissos =
    eventosMes.filter(
      (evento) =>
        evento.tipo ===
        "compromisso",
    ).length;

  const receitasMes =
    eventosMes.filter(
      (evento) =>
        evento.tipo === "receita",
    );

  const totalReceitas =
    receitasMes.reduce(
      (total, evento) =>
        total +
        Number(evento.valor || 0),
      0,
    );

  const pagamentosMes =
    eventosMes.filter(
      (evento) =>
        evento.tipo ===
          "pagamento" ||
        evento.tipo === "fatura",
    );

  const totalPagamentos =
    pagamentosMes.reduce(
      (total, evento) =>
        total +
        Number(evento.valor || 0),
      0,
    );

  function mudarMes(delta: number) {
    const data = new Date(
      ano,
      mes + delta,
      1,
    );

    setAno(data.getFullYear());
    setMes(data.getMonth());
    setSelecionada(iso(data));
  }

  function voltarHoje() {
    const hoje = new Date();

    setAno(hoje.getFullYear());
    setMes(hoje.getMonth());
    setSelecionada(iso(hoje));
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex justify-content-between flex-wrap gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">
              Painel
            </h1>

            <p className="text-secondary mb-0">
              Calendário de compromissos,
              vencimentos e faturas.
            </p>
          </div>

          <div className="d-flex gap-2">
            <Link
              href="/agenda"
              className="btn btn-outline-primary"
            >
              <CalendarDays
                size={18}
                className="me-2"
              />
              Agenda
            </Link>

            <Link
              href="/lancamentos"
              className="btn btn-primary"
            >
              <CircleDollarSign
                size={18}
                className="me-2"
              />
              Novo lançamento
            </Link>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <Resumo
            titulo="Compromissos no mês"
            valor={String(
              qtdCompromissos,
            )}
          />

          <Resumo
            titulo="Receitas no mês"
            valor={`${receitasMes.length} · ${moeda(
              totalReceitas,
            )}`}
            classe="text-success"
          />

          <Resumo
            titulo="Vencimentos no mês"
            valor={`${pagamentosMes.length} · ${moeda(
              totalPagamentos,
            )}`}
            classe="text-danger"
          />
        </div>

        <div className="row g-4">
          <div className="col-12 col-xl-8">
            <div className="card border-0 shadow-sm rounded-4">
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
                  <div>
                    <h4 className="fw-bold mb-2">
                      {meses[mes]} de {ano}
                    </h4>

                    <div className="d-flex gap-3 flex-wrap">
                      <Legenda
                        cor="#2563eb"
                        texto="Compromisso"
                      />

                      <Legenda
                        cor="#16a34a"
                        texto="Receita"
                      />

                      <Legenda
                        cor="#ef4444"
                        texto="Vencimento"
                      />

                      <Legenda
                        cor="#f59e0b"
                        texto="Fatura"
                      />

                      <Legenda
                        cor="linear-gradient(135deg,#2563eb 25%,#16a34a 25%,#16a34a 50%,#ef4444 50%,#ef4444 75%,#f59e0b 75%)"
                        texto="Mais de um tipo"
                      />
                    </div>
                  </div>

                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() =>
                        mudarMes(-1)
                      }
                    >
                      <ArrowLeft size={18} />
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline-primary"
                      onClick={voltarHoje}
                    >
                      Hoje
                    </button>

                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() =>
                        mudarMes(1)
                      }
                    >
                      <ArrowRight
                        size={18}
                      />
                    </button>
                  </div>
                </div>

                <div
                  className="calendario-grid"
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(7,minmax(0,1fr))",
                    gap: 6,
                  }}
                >
                  {semana.map(
                    (diaSemana) => (
                      <div
                        key={diaSemana}
                        className="text-center text-secondary fw-semibold py-2"
                      >
                        {diaSemana}
                      </div>
                    ),
                  )}

                  {dias.map((dia) => {
                    const data = iso(dia);

                    const eventosData =
                      mapa.get(data) || [];

                    const possuiCompromisso =
                      eventosData.some(
                        (evento) =>
                          evento.tipo ===
                          "compromisso",
                      );

                    const possuiReceita =
                      eventosData.some(
                        (evento) =>
                          evento.tipo ===
                          "receita",
                      );

                    const possuiPagamento =
                      eventosData.some(
                        (evento) =>
                          evento.tipo ===
                          "pagamento",
                      );

                    const possuiFatura =
                      eventosData.some(
                        (evento) =>
                          evento.tipo ===
                          "fatura",
                      );

                    const tipos = [
                      possuiCompromisso,
                      possuiReceita,
                      possuiPagamento,
                      possuiFatura,
                    ].filter(Boolean).length;

                    const cor =
                      tipos > 1
                        ? "linear-gradient(135deg,#2563eb 25%,#16a34a 25%,#16a34a 50%,#ef4444 50%,#ef4444 75%,#f59e0b 75%)"
                        : possuiCompromisso
                          ? "#2563eb"
                          : possuiReceita
                            ? "#16a34a"
                            : possuiFatura
                              ? "#f59e0b"
                              : possuiPagamento
                                ? "#ef4444"
                                : "transparent";

                    return (
                      <button
                        key={data}
                        type="button"
                        onClick={() =>
                          setSelecionada(data)
                        }
                        style={{
                          position:
                            "relative",
                          minHeight: 86,
                          border:
                            data ===
                            selecionada
                              ? "2px solid #2563eb"
                              : "1px solid #e4e7ec",
                          borderRadius: 14,
                          background:
                            data ===
                            iso(new Date())
                              ? "#eff6ff"
                              : "white",
                          padding: 9,
                          textAlign: "left",
                          opacity:
                            dia.getMonth() ===
                            mes
                              ? 1
                              : 0.45,
                        }}
                      >
                        <b>{dia.getDate()}</b>

                        {eventosData.length >
                          0 && (
                          <>
                            <span
                              style={{
                                position:
                                  "absolute",
                                top: 10,
                                right: 10,
                                width: 11,
                                height: 11,
                                borderRadius:
                                  "50%",
                                background:
                                  cor,
                              }}
                            />

                            <small className="d-block mt-3">
                              {
                                eventosData.length
                              }{" "}
                              evento
                              {eventosData.length !==
                              1
                                ? "s"
                                : ""}
                            </small>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4">
            <div className="card border-0 shadow-sm rounded-4">
              <div className="card-body p-4">
                <h5 className="fw-bold">
                  {dataBr(selecionada)}
                </h5>

                <p className="text-secondary">
                  Compromissos, receitas e vencimentos
                  desta data.
                </p>

                {eventosDia.length === 0 ? (
                  <div className="text-center py-4">
                    <CalendarDays
                      size={38}
                      className="text-secondary mb-3"
                    />

                    <p className="text-secondary mb-0">
                      Nenhum evento.
                    </p>
                  </div>
                ) : (
                  <div className="d-grid gap-3">
                    {eventosDia.map(
                      (evento) => (
                        <CardEvento
                          key={`${evento.tipo}-${evento.id}`}
                          evento={evento}
                        />
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        @media (max-width: 767.98px) {
          .calendario-grid {
            min-width: 720px;
          }
        }
      `}</style>
    </LayoutApp>
  );
}

function Resumo({
  titulo,
  valor,
  classe = "",
}: {
  titulo: string;
  valor: string;
  classe?: string;
}) {
  return (
    <div className="col-md-4">
      <div className="card border-0 shadow-sm rounded-4 h-100">
        <div className="card-body p-4">
          <small className="text-secondary">
            {titulo}
          </small>

          <h2
            className={`fw-bold mb-0 mt-2 ${classe}`}
          >
            {valor}
          </h2>
        </div>
      </div>
    </div>
  );
}

function Legenda({
  cor,
  texto,
}: {
  cor: string;
  texto: string;
}) {
  return (
    <small>
      <span
        style={{
          display: "inline-block",
          width: 10,
          height: 10,
          borderRadius: "50%",
          background: cor,
          marginRight: 6,
        }}
      />
      {texto}
    </small>
  );
}

function CardEvento({
  evento,
}: {
  evento: Evento;
}) {
  const configuracao = {
    compromisso: {
      cor: "#2563eb",
      fundo: "#eff6ff",
      icone: (
        <CalendarDays
          size={18}
          className="text-primary"
        />
      ),
      nome: "Compromisso",
    },

    receita: {
      cor: "#16a34a",
      fundo: "#f0fdf4",
      icone: (
        <CircleDollarSign
          size={18}
          className="text-success"
        />
      ),
      nome: "Receita",
    },

    pagamento: {
      cor: "#ef4444",
      fundo: "#fef2f2",
      icone: (
        <WalletCards
          size={18}
          className="text-danger"
        />
      ),
      nome: "Vencimento",
    },

    fatura: {
      cor: "#f59e0b",
      fundo: "#fffbeb",
      icone: (
        <CreditCard
          size={18}
          style={{
            color: "#d97706",
          }}
        />
      ),
      nome: "Fatura",
    },
  }[evento.tipo];

  const status = evento.statusPagamento;

  const statusConfig = {
    pago: {
      texto: "Pago",
      classe: "bg-success",
    },
    parcial: {
      texto: "Pago parcialmente",
      classe: "bg-info text-dark",
    },
    aberto: {
      texto: "Em aberto",
      classe: "bg-warning text-dark",
    },
  } as const;

  return (
    <div
      className="border rounded-4 p-3"
      style={{
        borderLeft: `5px solid ${configuracao.cor}`,
        background:
          configuracao.fundo,
      }}
    >
      <div className="d-flex justify-content-between gap-3">
        <div className="min-w-0">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <small
              className="fw-semibold"
              style={{
                color:
                  configuracao.cor,
              }}
            >
              {configuracao.nome}
            </small>

            {status && (
              <span
                className={`badge ${statusConfig[status].classe}`}
              >
                {
                  statusConfig[status]
                    .texto
                }
              </span>
            )}
          </div>

          <b className="d-block mt-1">
            {evento.titulo}
          </b>
        </div>

        {configuracao.icone}
      </div>

      <div className="row g-2 mt-2 small">
        {evento.hora && (
          <CampoEvento
            titulo="Horário"
            valor={evento.hora}
          />
        )}

        {evento.local && (
          <CampoEvento
            titulo="Local"
            valor={evento.local}
          />
        )}

        {evento.descricao && (
          <CampoEvento
            titulo="Descrição"
            valor={evento.descricao}
            colunas="col-12"
          />
        )}

        {evento.categoriaNome && (
          <CampoEvento
            titulo="Categoria"
            valor={
              evento.categoriaNome
            }
          />
        )}

        {evento.valorOriginal !==
          undefined && (
          <CampoEvento
            titulo={
              evento.tipo ===
              "receita"
                ? "Valor da receita"
                : evento.tipo ===
                    "fatura"
                  ? "Total da fatura"
                  : "Valor total"
            }
            valor={moeda(
              evento.valorOriginal,
            )}
            destaque
          />
        )}

        {evento.valorPago !==
          undefined && (
          <CampoEvento
            titulo={
              evento.tipo ===
              "receita"
                ? "Valor recebido"
                : "Valor pago"
            }
            valor={moeda(
              evento.valorPago,
            )}
            classe="text-success"
          />
        )}

        {evento.saldo !== undefined && (
          <CampoEvento
            titulo={
              evento.tipo ===
              "receita"
                ? "Valor a receber"
                : "Saldo em aberto"
            }
            valor={moeda(
              evento.saldo,
            )}
            classe={
              evento.saldo > 0
                ? "text-danger"
                : "text-success"
            }
          />
        )}

        {evento.dataPagamento && (
          <CampoEvento
            titulo={
              evento.tipo ===
              "receita"
                ? "Data do recebimento"
                : "Data do pagamento"
            }
            valor={dataBr(
              evento.dataPagamento,
            )}
          />
        )}

        {evento.contaNome && (
          <CampoEvento
            titulo="Conta"
            valor={
              evento.contaNome
            }
          />
        )}

        {evento.formaPagamento && (
          <CampoEvento
            titulo="Forma de pagamento"
            valor={
              evento.formaPagamento
            }
          />
        )}

        {evento.cartaoNome && (
          <CampoEvento
            titulo="Cartão"
            valor={
              evento.cartaoNome
            }
          />
        )}

        {evento.competencia && (
          <CampoEvento
            titulo="Competência da fatura"
            valor={formatarCompetencia(
              evento.competencia,
            )}
          />
        )}

        {evento.parcela && (
          <CampoEvento
            titulo="Parcela"
            valor={evento.parcela}
          />
        )}

        {evento.detalhe &&
          !evento.descricao &&
          !evento.local && (
            <CampoEvento
              titulo="Detalhes"
              valor={evento.detalhe}
              colunas="col-12"
            />
          )}

        {evento.observacao && (
          <CampoEvento
            titulo="Observação"
            valor={
              evento.observacao
            }
            colunas="col-12"
          />
        )}
      </div>

      {evento.tipo === "fatura" &&
        evento.itensFatura &&
        evento.itensFatura.length >
          0 && (
          <details className="mt-3">
            <summary className="fw-semibold">
              Ver compras da fatura (
              {
                evento.itensFatura
                  .length
              }
              )
            </summary>

            <div className="d-grid gap-2 mt-2">
              {evento.itensFatura.map(
                (item) => (
                  <div
                    key={item.id}
                    className="bg-white border rounded-3 p-2"
                  >
                    <div className="d-flex justify-content-between gap-3">
                      <div>
                        <strong className="d-block">
                          {
                            item.descricao
                          }
                        </strong>

                        <small className="text-secondary">
                          {item.categoriaNome ||
                            "Sem categoria"}
                          {item.parcela
                            ? ` · Parcela ${item.parcela}`
                            : ""}
                        </small>
                      </div>

                      <div className="text-end">
                        <strong
                          className={
                            item.pago
                              ? "text-success"
                              : "text-danger"
                          }
                        >
                          {moeda(
                            item.valor,
                          )}
                        </strong>

                        <small className="d-block text-secondary">
                          {item.pago
                            ? "Pago"
                            : "Em aberto"}
                        </small>
                      </div>
                    </div>
                  </div>
                ),
              )}
            </div>
          </details>
        )}
    </div>
  );
}

function CampoEvento({
  titulo,
  valor,
  colunas = "col-12 col-sm-6",
  classe = "",
  destaque = false,
}: {
  titulo: string;
  valor: string;
  colunas?: string;
  classe?: string;
  destaque?: boolean;
}) {
  return (
    <div className={colunas}>
      <span className="text-secondary d-block">
        {titulo}
      </span>

      <strong
        className={`${classe} ${
          destaque ? "fs-6" : ""
        }`}
      >
        {valor}
      </strong>
    </div>
  );
}
