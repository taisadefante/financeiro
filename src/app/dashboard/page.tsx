"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Lancamento, MetaMensal, MovimentacaoFinanceira } from "@/lib/types";
import { gerarAnaliseIA, mesAtual, moeda } from "@/lib/utils";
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
  Clock3,
  PiggyBank,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type StatusCompromisso = "pendente" | "concluido" | "cancelado";

type Compromisso = {
  id: string;
  userId: string;
  titulo: string;
  descricao?: string;
  data: string;
  hora?: string;
  local?: string;
  status: StatusCompromisso;
};

type EventoCalendario =
  | {
      id: string;
      origem: "compromisso";
      titulo: string;
      data: string;
      hora?: string;
      detalhe?: string;
      status?: string;
    }
  | {
      id: string;
      origem: "pagamento";
      titulo: string;
      data: string;
      valor: number;
      detalhe?: string;
      status?: string;
    };

const nomesMeses = [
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

const diasSemana = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function dataLocalISO(data: Date) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function formatarData(data: string) {
  if (!data) return "-";

  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function extrairMesDoLancamento(lancamento: Lancamento) {
  const item = lancamento as Lancamento & {
    competenciaFatura?: string;
    faturaMes?: string;
    competencia?: string;
  };

  return (
    item.competenciaFatura ||
    item.faturaMes ||
    item.competencia ||
    item.mes ||
    ""
  );
}

function extrairDataDoLancamento(lancamento: Lancamento) {
  const item = lancamento as Lancamento & {
    vencimento?: string;
    dataVencimento?: string;
    competenciaFatura?: string;
    faturaMes?: string;
    competencia?: string;
  };

  const dataDireta =
    item.dataVencimento ||
    item.vencimento ||
    item.data ||
    "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(dataDireta)) {
    return dataDireta;
  }

  const competencia =
    item.competenciaFatura ||
    item.faturaMes ||
    item.competencia ||
    item.mes ||
    "";

  if (/^\d{4}-\d{2}$/.test(competencia)) {
    return `${competencia}-01`;
  }

  return "";
}

function lancamentoEhDespesa(lancamento: Lancamento) {
  const tipo = String(lancamento.tipo || "").toLocaleLowerCase("pt-BR");

  return !["receita", "entrada"].includes(tipo);
}

export default function DashboardPage() {
  const { user } = useAuth();

  const mesInicial = mesAtual();
  const [anoInicial, numeroMesInicial] = mesInicial.split("-").map(Number);

  const [mes, setMes] = useState(mesInicial);
  const [anoCalendario, setAnoCalendario] = useState(anoInicial);
  const [mesCalendario, setMesCalendario] = useState(numeroMesInicial - 1);
  const [dataSelecionada, setDataSelecionada] = useState(
    dataLocalISO(new Date()),
  );

  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [metas, setMetas] = useState<MetaMensal[]>([]);
  const [movimentacoes, setMovimentacoes] = useState<
    MovimentacaoFinanceira[]
  >([]);
  const [compromissos, setCompromissos] = useState<Compromisso[]>([]);

  useEffect(() => {
    if (!user) return;

    const filtro = where("userId", "==", user.uid);

    const u1 = onSnapshot(
      query(collection(db, "lancamentos"), filtro),
      (snap) =>
        setLancamentos(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as Lancamento[],
        ),
    );

    const u2 = onSnapshot(
      query(collection(db, "metas"), filtro),
      (snap) =>
        setMetas(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as MetaMensal[],
        ),
    );

    const u3 = onSnapshot(
      query(collection(db, "movimentacoes"), filtro),
      (snap) =>
        setMovimentacoes(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as MovimentacaoFinanceira[],
        ),
    );

    const u4 = onSnapshot(
      query(collection(db, "compromissos"), filtro),
      (snap) =>
        setCompromissos(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as Compromisso[],
        ),
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user]);

  useEffect(() => {
    const [anoSelecionado, mesSelecionado] = mes.split("-").map(Number);

    if (!anoSelecionado || !mesSelecionado) return;

    setAnoCalendario(anoSelecionado);
    setMesCalendario(mesSelecionado - 1);
    setDataSelecionada(
      `${anoSelecionado}-${String(mesSelecionado).padStart(2, "0")}-01`,
    );
  }, [mes]);

  const lancamentosMes = useMemo(
    () =>
      lancamentos.filter(
        (item) => extrairMesDoLancamento(item) === mes,
      ),
    [lancamentos, mes],
  );

  const metasMes = useMemo(
    () => metas.filter((item) => item.mes === mes),
    [metas, mes],
  );

  const analise = useMemo(
    () => gerarAnaliseIA(lancamentosMes, metasMes),
    [lancamentosMes, metasMes],
  );

  const fluxoCaixa = useMemo(
    () =>
      movimentacoes
        .filter(
          (item) =>
            item.mes === mes &&
            !item.estornada &&
            item.tipo !== "compra_cartao",
        )
        .reduce((saldo, item) => {
          if (item.tipo === "entrada") {
            return saldo + Number(item.valor);
          }

          if (["saida", "pagamento_fatura"].includes(item.tipo)) {
            return saldo - Number(item.valor);
          }

          return saldo;
        }, 0),
    [movimentacoes, mes],
  );

  const cards = [
    {
      titulo: "Receitas",
      valor: analise.totalReceitas,
      classe: "text-success",
      icone: <TrendingUp />,
    },
    {
      titulo: "Despesas",
      valor: analise.totalDespesas,
      classe: "text-danger",
      icone: <TrendingDown />,
    },
    {
      titulo: "Guardado",
      valor: analise.totalPoupanca,
      classe: "text-primary",
      icone: <PiggyBank />,
    },
    {
      titulo: "Fluxo de caixa",
      valor: fluxoCaixa,
      classe: fluxoCaixa >= 0 ? "text-success" : "text-danger",
      icone: <CircleDollarSign />,
    },
  ];

  const eventosCalendario = useMemo<EventoCalendario[]>(() => {
    const eventosCompromissos: EventoCalendario[] = compromissos
      .filter(
        (compromisso) =>
          compromisso.data &&
          compromisso.status !== "cancelado",
      )
      .map((compromisso) => ({
        id: compromisso.id,
        origem: "compromisso",
        titulo: compromisso.titulo,
        data: compromisso.data,
        hora: compromisso.hora,
        detalhe: compromisso.local || compromisso.descricao,
        status: compromisso.status,
      }));

    const eventosPagamentos: EventoCalendario[] = lancamentos
      .filter(lancamentoEhDespesa)
      .map((lancamento) => {
        const item = lancamento as Lancamento & {
          cartaoNome?: string;
          contaNome?: string;
          categoriaNome?: string;
        };

        return {
          id: lancamento.id,
          origem: "pagamento",
          titulo: lancamento.descricao || "Pagamento",
          data: extrairDataDoLancamento(lancamento),
          valor: Number(lancamento.valor || 0),
          detalhe:
            item.cartaoNome ||
            item.contaNome ||
            item.categoriaNome ||
            "",
          status: String(lancamento.status || ""),
        };
      })
      .filter((evento) => Boolean(evento.data));

    return [...eventosCompromissos, ...eventosPagamentos];
  }, [compromissos, lancamentos]);

  const eventosPorData = useMemo(() => {
    const mapa = new Map<string, EventoCalendario[]>();

    eventosCalendario.forEach((evento) => {
      const listaAtual = mapa.get(evento.data) || [];
      listaAtual.push(evento);
      mapa.set(evento.data, listaAtual);
    });

    return mapa;
  }, [eventosCalendario]);

  const diasCalendario = useMemo(() => {
    const primeiroDia = new Date(
      anoCalendario,
      mesCalendario,
      1,
    );
    const ultimoDia = new Date(
      anoCalendario,
      mesCalendario + 1,
      0,
    );

    const inicioGrade = new Date(
      anoCalendario,
      mesCalendario,
      1 - primeiroDia.getDay(),
    );

    const fimGrade = new Date(
      anoCalendario,
      mesCalendario,
      ultimoDia.getDate() + (6 - ultimoDia.getDay()),
    );

    const dias: Date[] = [];
    const cursor = new Date(inicioGrade);

    while (cursor <= fimGrade) {
      dias.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }

    return dias;
  }, [anoCalendario, mesCalendario]);

  const eventosSelecionados = useMemo(
    () =>
      [...(eventosPorData.get(dataSelecionada) || [])].sort(
        (a, b) => {
          if (a.origem !== b.origem) {
            return a.origem === "compromisso" ? -1 : 1;
          }

          if (
            a.origem === "compromisso" &&
            b.origem === "compromisso"
          ) {
            return String(a.hora || "23:59").localeCompare(
              String(b.hora || "23:59"),
            );
          }

          return a.titulo.localeCompare(b.titulo);
        },
      ),
    [dataSelecionada, eventosPorData],
  );

  const resumoCalendario = useMemo(() => {
    const prefixo = `${anoCalendario}-${String(
      mesCalendario + 1,
    ).padStart(2, "0")}`;

    const compromissosDoMes = eventosCalendario.filter(
      (evento) =>
        evento.origem === "compromisso" &&
        evento.data.startsWith(prefixo),
    );

    const pagamentosDoMes = eventosCalendario.filter(
      (
        evento,
      ): evento is Extract<
        EventoCalendario,
        { origem: "pagamento" }
      > =>
        evento.origem === "pagamento" &&
        evento.data.startsWith(prefixo),
    );

    return {
      compromissos: compromissosDoMes.length,
      pagamentos: pagamentosDoMes.length,
      totalPagamentos: pagamentosDoMes.reduce(
        (total, pagamento) => total + pagamento.valor,
        0,
      ),
    };
  }, [anoCalendario, eventosCalendario, mesCalendario]);

  function mudarMesCalendario(diferenca: number) {
    const novaData = new Date(
      anoCalendario,
      mesCalendario + diferenca,
      1,
    );

    const novoAno = novaData.getFullYear();
    const novoMes = novaData.getMonth();

    setAnoCalendario(novoAno);
    setMesCalendario(novoMes);
    setMes(
      `${novoAno}-${String(novoMes + 1).padStart(2, "0")}`,
    );
  }

  function voltarParaHoje() {
    const hoje = new Date();

    setAnoCalendario(hoje.getFullYear());
    setMesCalendario(hoje.getMonth());
    setMes(
      `${hoje.getFullYear()}-${String(
        hoje.getMonth() + 1,
      ).padStart(2, "0")}`,
    );
    setDataSelecionada(dataLocalISO(hoje));
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">
              Painel financeiro
            </h1>
            <p className="text-secondary mb-0">
              Orçamento, movimentações, pagamentos e compromissos.
            </p>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Link
              href="/agenda"
              className="btn btn-outline-primary"
            >
              <CalendarDays size={18} className="me-2" />
              Agenda
            </Link>

            <Link
              href="/lancamentos"
              className="btn btn-primary"
            >
              <CircleDollarSign size={18} className="me-2" />
              Lançamentos
            </Link>

            <input
              type="month"
              className="form-control"
              style={{ maxWidth: 190 }}
              value={mes}
              onChange={(evento) => setMes(evento.target.value)}
            />
          </div>
        </div>

        <div className="row g-3 mb-4">
          {cards.map((card) => (
            <div
              className="col-12 col-md-6 col-xl-3"
              key={card.titulo}
            >
              <div className="card border-0 shadow-sm rounded-4 h-100">
                <div className="card-body p-4 d-flex justify-content-between">
                  <div>
                    <small className="text-secondary">
                      {card.titulo}
                    </small>

                    <h4
                      className={`fw-bold mt-2 ${card.classe}`}
                    >
                      {moeda(card.valor)}
                    </h4>
                  </div>

                  <div className={card.classe}>
                    {card.icone}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="row g-4 mb-4">
          <div className="col-12 col-xl-7">
            <div className="card border-0 shadow-sm rounded-4 h-100">
              <div className="card-body p-4">
                <h4 className="fw-bold">
                  Onde você mais gasta
                </h4>

                <p className="text-secondary">
                  Compras e despesas por competência.
                </p>

                {analise.ranking.map(
                  ([nome, valor], indice) => (
                    <div className="mb-3" key={nome}>
                      <div className="d-flex justify-content-between">
                        <strong>
                          {indice + 1}. {nome}
                        </strong>

                        <strong>{moeda(valor)}</strong>
                      </div>

                      <div
                        className="progress mt-2"
                        style={{ height: 8 }}
                      >
                        <div
                          className="progress-bar"
                          style={{
                            width: `${Math.min(
                              100,
                              (valor /
                                Math.max(
                                  analise.totalDespesas,
                                  1,
                                )) *
                                100,
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ),
                )}

                {!analise.ranking.length && (
                  <div className="text-center text-secondary py-5">
                    <ReceiptText
                      size={42}
                      className="mb-3"
                    />

                    <div>Nenhum gasto neste mês.</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-5">
            <div className="card border-0 shadow-sm rounded-4 mb-4">
              <div className="card-body p-4">
                <h4 className="fw-bold">Resumo</h4>

                <div className="d-flex justify-content-between border-bottom py-2">
                  <span>Saldo orçamentário</span>
                  <strong>{moeda(analise.saldo)}</strong>
                </div>

                <div className="d-flex justify-content-between py-2">
                  <span>Fluxo real</span>
                  <strong>{moeda(fluxoCaixa)}</strong>
                </div>
              </div>
            </div>

            <div className="card border-0 shadow-sm rounded-4">
              <div className="card-body p-4">
                <h4 className="fw-bold">
                  Alertas de metas
                </h4>

                {analise.alertas.map((alerta, indice) => {
                  const alertaNormalizado =
                    typeof alerta === "string"
                      ? {
                          categoria: `alerta-${indice}`,
                          texto: alerta,
                        }
                      : alerta;

                  return (
                    <div
                      className="alert alert-warning mb-2"
                      key={
                        alertaNormalizado.categoria ||
                        `alerta-${indice}`
                      }
                    >
                      {alertaNormalizado.texto}
                    </div>
                  );
                })}

                {!analise.alertas.length && (
                  <p className="text-secondary mb-0">
                    Nenhum alerta no momento.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="row g-4">
          <div className="col-12 col-xl-8">
            <div className="card border-0 shadow-sm rounded-4">
              <div className="card-body p-3 p-lg-4">
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                  <div>
                    <h4 className="fw-bold mb-1">
                      Calendário —{" "}
                      {nomesMeses[mesCalendario]} de{" "}
                      {anoCalendario}
                    </h4>

                    <div className="d-flex flex-wrap gap-3">
                      <small className="d-flex align-items-center gap-2">
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            background: "#2563eb",
                          }}
                        />
                        Compromisso
                      </small>

                      <small className="d-flex align-items-center gap-2">
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            background: "#ef4444",
                          }}
                        />
                        Pagamento
                      </small>

                      <small className="d-flex align-items-center gap-2">
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            background:
                              "linear-gradient(135deg,#2563eb 50%,#ef4444 50%)",
                          }}
                        />
                        Ambos
                      </small>
                    </div>
                  </div>

                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-light"
                      title="Mês anterior"
                      onClick={() =>
                        mudarMesCalendario(-1)
                      }
                    >
                      <ArrowLeft size={18} />
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline-primary"
                      onClick={voltarParaHoje}
                    >
                      Hoje
                    </button>

                    <button
                      type="button"
                      className="btn btn-light"
                      title="Próximo mês"
                      onClick={() =>
                        mudarMesCalendario(1)
                      }
                    >
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </div>

                <div className="row g-3 mb-4">
                  <div className="col-12 col-md-4">
                    <div className="border rounded-4 p-3 h-100">
                      <small className="text-secondary">
                        Compromissos
                      </small>

                      <h4 className="fw-bold text-primary mt-2 mb-0">
                        {resumoCalendario.compromissos}
                      </h4>
                    </div>
                  </div>

                  <div className="col-12 col-md-4">
                    <div className="border rounded-4 p-3 h-100">
                      <small className="text-secondary">
                        Pagamentos
                      </small>

                      <h4 className="fw-bold text-danger mt-2 mb-0">
                        {resumoCalendario.pagamentos}
                      </h4>
                    </div>
                  </div>

                  <div className="col-12 col-md-4">
                    <div className="border rounded-4 p-3 h-100">
                      <small className="text-secondary">
                        Total a pagar
                      </small>

                      <h4 className="fw-bold text-danger mt-2 mb-0">
                        {moeda(
                          resumoCalendario.totalPagamentos,
                        )}
                      </h4>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(7, minmax(0, 1fr))",
                    gap: 6,
                  }}
                >
                  {diasSemana.map((dia) => (
                    <div
                      key={dia}
                      className="text-center fw-semibold text-secondary py-2"
                      style={{ fontSize: 13 }}
                    >
                      {dia}
                    </div>
                  ))}

                  {diasCalendario.map((dia) => {
                    const dataDia = dataLocalISO(dia);
                    const eventosDia =
                      eventosPorData.get(dataDia) || [];

                    const possuiCompromisso =
                      eventosDia.some(
                        (evento) =>
                          evento.origem ===
                          "compromisso",
                      );

                    const possuiPagamento =
                      eventosDia.some(
                        (evento) =>
                          evento.origem === "pagamento",
                      );

                    const selecionado =
                      dataDia === dataSelecionada;

                    const pertenceAoMes =
                      dia.getMonth() === mesCalendario;

                    const hoje =
                      dataDia ===
                      dataLocalISO(new Date());

                    let corMarcacao = "transparent";

                    if (
                      possuiCompromisso &&
                      possuiPagamento
                    ) {
                      corMarcacao =
                        "linear-gradient(135deg,#2563eb 50%,#ef4444 50%)";
                    } else if (possuiCompromisso) {
                      corMarcacao = "#2563eb";
                    } else if (possuiPagamento) {
                      corMarcacao = "#ef4444";
                    }

                    return (
                      <button
                        key={dataDia}
                        type="button"
                        onClick={() =>
                          setDataSelecionada(dataDia)
                        }
                        style={{
                          position: "relative",
                          minHeight: 86,
                          border: selecionado
                            ? "2px solid #2563eb"
                            : "1px solid #e4e7ec",
                          borderRadius: 14,
                          background: hoje
                            ? "#eff6ff"
                            : "white",
                          padding: 9,
                          textAlign: "left",
                          opacity: pertenceAoMes
                            ? 1
                            : 0.4,
                        }}
                      >
                        <span
                          className={
                            hoje
                              ? "fw-bold text-primary"
                              : ""
                          }
                        >
                          {dia.getDate()}
                        </span>

                        {eventosDia.length > 0 && (
                          <>
                            <span
                              style={{
                                position: "absolute",
                                top: 10,
                                right: 10,
                                width: 11,
                                height: 11,
                                borderRadius: "50%",
                                background: corMarcacao,
                              }}
                            />

                            <small
                              className="d-block mt-3 text-truncate"
                              style={{ fontSize: 11 }}
                            >
                              {eventosDia.length} evento
                              {eventosDia.length !== 1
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
            <div
              className="card border-0 shadow-sm rounded-4"
              style={{
                position: "sticky",
                top: 20,
              }}
            >
              <div className="card-body p-4">
                <h5 className="fw-bold mb-1">
                  {formatarData(dataSelecionada)}
                </h5>

                <p className="text-secondary">
                  Compromissos e pagamentos desta data.
                </p>

                {eventosSelecionados.length === 0 ? (
                  <div className="text-center py-4">
                    <CalendarDays
                      size={38}
                      className="text-secondary mb-3"
                    />

                    <p className="text-secondary mb-0">
                      Nenhum evento nesta data.
                    </p>
                  </div>
                ) : (
                  <div className="d-grid gap-3">
                    {eventosSelecionados.map(
                      (evento) => (
                        <div
                          key={`${evento.origem}-${evento.id}`}
                          className="border rounded-4 p-3"
                          style={{
                            borderLeft:
                              evento.origem ===
                              "compromisso"
                                ? "5px solid #2563eb"
                                : "5px solid #ef4444",
                          }}
                        >
                          <div className="d-flex justify-content-between gap-2">
                            <strong>
                              {evento.titulo}
                            </strong>

                            {evento.origem ===
                            "compromisso" ? (
                              <CalendarDays
                                size={18}
                                className="text-primary flex-shrink-0"
                              />
                            ) : (
                              <WalletCards
                                size={18}
                                className="text-danger flex-shrink-0"
                              />
                            )}
                          </div>

                          {evento.origem ===
                          "compromisso" ? (
                            <>
                              {evento.hora && (
                                <small className="d-block text-secondary mt-2">
                                  <Clock3
                                    size={13}
                                    className="me-1"
                                  />
                                  {evento.hora}
                                </small>
                              )}

                              {evento.detalhe && (
                                <small className="d-block text-secondary mt-1">
                                  {evento.detalhe}
                                </small>
                              )}
                            </>
                          ) : (
                            <>
                              <strong className="d-block text-danger mt-2">
                                {moeda(evento.valor)}
                              </strong>

                              {evento.detalhe && (
                                <small className="d-block text-secondary">
                                  {evento.detalhe}
                                </small>
                              )}
                            </>
                          )}
                        </div>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </LayoutApp>
  );
}