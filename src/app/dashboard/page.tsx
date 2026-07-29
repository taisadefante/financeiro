"use client";

import LayoutApp from "@/components/LayoutApp";
import BotaoModalLancamento from "@/components/lancamentos/BotaoModalLancamento";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  Lancamento,
  MetaMensal,
} from "@/lib/types";
import {
  gerarAnaliseIA,
  mesAtual,
  moeda,
} from "@/lib/utils";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  BrainCircuit,
  CircleDollarSign,
  PiggyBank,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

interface LancamentoFirestore
  extends Lancamento {
  id: string;
  valorOriginal?: number;
  valorPagoAcumulado?: number;
  pagamentoParcial?: boolean;
  partePaga?: boolean;
  dataPagamento?: string;
  ultimoPagamentoEm?: string;
}

interface MetaMensalFirestore
  extends MetaMensal {
  id: string;
}

export default function Dashboard() {
  const { user } = useAuth();

  const [mes, setMes] =
    useState(mesAtual());

  const [lancamentos, setLancamentos] =
    useState<LancamentoFirestore[]>([]);

  const [metas, setMetas] = useState<
    MetaMensalFirestore[]
  >([]);

  const [
    carregandoLancamentos,
    setCarregandoLancamentos,
  ] = useState(true);

  const [
    carregandoMetas,
    setCarregandoMetas,
  ] = useState(true);

  useEffect(() => {
    if (!user) {
      setLancamentos([]);
      setCarregandoLancamentos(false);
      return;
    }

    setCarregandoLancamentos(true);

    const consulta = query(
      collection(db, "lancamentos"),
      where("userId", "==", user.uid),
      where("mes", "==", mes),
    );

    const cancelar = onSnapshot(
      consulta,
      (snapshot) => {
        setLancamentos(
          snapshot.docs.map(
            (documento) => ({
              id: documento.id,
              ...documento.data(),
            }),
          ) as LancamentoFirestore[],
        );

        setCarregandoLancamentos(false);
      },
      (error) => {
        console.error(
          "Erro ao carregar lançamentos:",
          error,
        );

        setLancamentos([]);
        setCarregandoLancamentos(false);
      },
    );

    return cancelar;
  }, [user, mes]);

  useEffect(() => {
    if (!user) {
      setMetas([]);
      setCarregandoMetas(false);
      return;
    }

    setCarregandoMetas(true);

    const consulta = query(
      collection(db, "metas"),
      where("userId", "==", user.uid),
      where("mes", "==", mes),
    );

    const cancelar = onSnapshot(
      consulta,
      (snapshot) => {
        setMetas(
          snapshot.docs.map(
            (documento) => ({
              id: documento.id,
              ...documento.data(),
            }),
          ) as MetaMensalFirestore[],
        );

        setCarregandoMetas(false);
      },
      (error) => {
        console.error(
          "Erro ao carregar metas:",
          error,
        );

        setMetas([]);
        setCarregandoMetas(false);
      },
    );

    return cancelar;
  }, [user, mes]);

  const carregando =
    carregandoLancamentos ||
    carregandoMetas;

  const lancamentosPrincipais =
    useMemo(
      () =>
        lancamentos.filter(
          (lancamento) =>
            !lancamento.partePaga,
        ),
      [lancamentos],
    );

  const analise = useMemo(
    () =>
      gerarAnaliseIA(
        lancamentosPrincipais,
        metas,
      ),
    [lancamentosPrincipais, metas],
  );

  const totalReceitas = Number(
    analise.totalReceitas || 0,
  );

  const totalDespesas = Number(
    analise.totalDespesas || 0,
  );

  const totalPoupanca = Number(
    analise.totalPoupanca || 0,
  );

  const saldo = Number(
    analise.saldo || 0,
  );

  const gastosPagos = useMemo(
    () =>
      lancamentosPrincipais
        .filter(
          (lancamento) =>
            lancamento.tipo ===
              "despesa" ||
            lancamento.tipo === "cartao",
        )
        .reduce((total, lancamento) => {
          if (lancamento.pago) {
            return (
              total +
              Number(
                lancamento.valorOriginal ||
                  lancamento.valor ||
                  0,
              )
            );
          }

          return (
            total +
            Number(
              lancamento.valorPagoAcumulado ||
                0,
            )
          );
        }, 0),
    [lancamentosPrincipais],
  );

  const gastosAbertos = useMemo(
    () =>
      lancamentosPrincipais
        .filter(
          (lancamento) =>
            !lancamento.pago &&
            (lancamento.tipo ===
              "despesa" ||
              lancamento.tipo ===
                "cartao"),
        )
        .reduce(
          (total, lancamento) =>
            total +
            Number(
              lancamento.valor || 0,
            ),
          0,
        ),
    [lancamentosPrincipais],
  );

  const ultimosGastos = useMemo(
    () =>
      [...lancamentosPrincipais]
        .filter(
          (lancamento) =>
            lancamento.tipo ===
              "despesa" ||
            lancamento.tipo === "cartao",
        )
        .sort((a, b) => {
          const dataA = String(
            a.dataPagamento ||
              a.ultimoPagamentoEm ||
              a.data ||
              "",
          );

          const dataB = String(
            b.dataPagamento ||
              b.ultimoPagamentoEm ||
              b.data ||
              "",
          );

          return dataB.localeCompare(dataA);
        })
        .slice(0, 6),
    [lancamentosPrincipais],
  );

  const cards = [
    {
      titulo: "Receitas",
      valor: totalReceitas,
      cor: "#16a34a",
      icone: <TrendingUp size={22} />,
      fundo:
        "rgba(22, 163, 74, 0.1)",
    },
    {
      titulo: "Despesas",
      valor: totalDespesas,
      cor: "#dc2626",
      icone: <TrendingDown size={22} />,
      fundo:
        "rgba(220, 38, 38, 0.1)",
    },
    {
      titulo: "Guardado",
      valor: totalPoupanca,
      cor: "#2563eb",
      icone: <PiggyBank size={22} />,
      fundo:
        "rgba(37, 99, 235, 0.1)",
    },
    {
      titulo: "Saldo livre",
      valor: saldo,
      cor:
        saldo >= 0
          ? "#7c3aed"
          : "#dc2626",
      icone: (
        <CircleDollarSign size={22} />
      ),
      fundo:
        saldo >= 0
          ? "rgba(124, 58, 237, 0.1)"
          : "rgba(220, 38, 38, 0.1)",
    },
  ];

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-end mb-4 gap-3">
          <div>
            <h1 className="fw-bold mb-1">
              Dashboard estratégico
            </h1>

            <p className="text-secondary mb-0">
              Registre gastos do dia a dia e
              acompanhe exatamente onde seu
              dinheiro foi utilizado.
            </p>
          </div>

          <div className="d-flex flex-column flex-sm-row gap-2">
            <BotaoModalLancamento
              texto="Cadastrar lançamento"
            />

            <input
              type="month"
              className="form-control"
              value={mes}
              onChange={(evento) =>
                setMes(evento.target.value)
              }
              style={{
                maxWidth: 190,
                minHeight: 44,
                borderRadius: 12,
              }}
            />
          </div>
        </div>

        <div className="row g-3 mb-4">
          {cards.map((card) => (
            <div
              className="col-12 col-md-6 col-xl-3"
              key={card.titulo}
            >
              <div
                className="card border-0 shadow-sm h-100"
                style={{
                  borderRadius: 20,
                }}
              >
                <div className="card-body p-4">
                  <div className="d-flex justify-content-between gap-3">
                    <div>
                      <div className="text-secondary fw-semibold">
                        {card.titulo}
                      </div>

                      <div
                        className="fw-bold mt-2"
                        style={{
                          fontSize: 27,
                          color: card.cor,
                        }}
                      >
                        {moeda(card.valor)}
                      </div>
                    </div>

                    <div
                      className="d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 13,
                        backgroundColor:
                          card.fundo,
                        color: card.cor,
                      }}
                    >
                      {card.icone}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="row g-3 mb-4">
          <div className="col-12 col-md-6">
            <div
              className="card border-0 shadow-sm h-100"
              style={{
                borderRadius: 20,
              }}
            >
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-3">
                  <div
                    className="d-flex align-items-center justify-content-center"
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 14,
                      backgroundColor:
                        "rgba(25, 135, 84, 0.1)",
                      color: "#198754",
                    }}
                  >
                    <WalletCards size={23} />
                  </div>

                  <div>
                    <span className="text-secondary fw-semibold">
                      Gastos já pagos
                    </span>

                    <h4 className="fw-bold mb-0 text-success">
                      {moeda(gastosPagos)}
                    </h4>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-md-6">
            <div
              className="card border-0 shadow-sm h-100"
              style={{
                borderRadius: 20,
              }}
            >
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-3">
                  <div
                    className="d-flex align-items-center justify-content-center"
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 14,
                      backgroundColor:
                        "rgba(255, 193, 7, 0.14)",
                      color: "#b78103",
                    }}
                  >
                    <ReceiptText size={23} />
                  </div>

                  <div>
                    <span className="text-secondary fw-semibold">
                      Gastos em aberto
                    </span>

                    <h4 className="fw-bold mb-0 text-warning">
                      {moeda(
                        gastosAbertos,
                      )}
                    </h4>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {carregando ? (
          <div
            className="card border-0 shadow-sm"
            style={{
              borderRadius: 22,
            }}
          >
            <div className="card-body text-center py-5">
              <p className="text-secondary mb-0">
                Carregando dados
                financeiros...
              </p>
            </div>
          </div>
        ) : (
          <div className="row g-4">
            <div className="col-12 col-xl-7">
              <div
                className="card border-0 shadow-sm h-100"
                style={{
                  borderRadius: 22,
                }}
              >
                <div className="card-body p-4">
                  <h4 className="fw-bold mb-1">
                    Onde você mais gasta
                  </h4>

                  <p className="text-secondary mb-4">
                    Todos os lançamentos
                    aparecem juntos neste
                    ranking.
                  </p>

                  {analise.ranking.length ===
                    0 && (
                    <div className="text-center py-5">
                      <ReceiptText
                        size={44}
                        className="text-secondary mb-3"
                      />

                      <h6 className="fw-bold">
                        Nenhum gasto lançado
                        neste mês
                      </h6>

                      <p className="text-secondary mb-0">
                        Use o botão “Cadastrar
                        lançamento” para registrar
                        um novo gasto.
                      </p>
                    </div>
                  )}

                  {analise.ranking.map(
                    (
                      [nome, valor],
                      indice,
                    ) => {
                      const percentual =
                        Math.min(
                          100,
                          (Number(valor) /
                            Math.max(
                              totalDespesas,
                              1,
                            )) *
                            100,
                        );

                      return (
                        <div
                          key={`${nome}-${indice}`}
                          className="mb-4"
                        >
                          <div className="d-flex justify-content-between gap-3 mb-2">
                            <div className="d-flex align-items-center gap-2 min-w-0">
                              <span
                                className="d-inline-flex align-items-center justify-content-center fw-bold flex-shrink-0"
                                style={{
                                  width: 30,
                                  height: 30,
                                  borderRadius: 10,
                                  backgroundColor:
                                    indice === 0
                                      ? "#fff3cd"
                                      : "#f1f5f9",
                                  color:
                                    indice === 0
                                      ? "#856404"
                                      : "#475569",
                                }}
                              >
                                {indice + 1}
                              </span>

                              <strong className="text-truncate">
                                {nome}
                              </strong>
                            </div>

                            <strong>
                              {moeda(
                                Number(valor),
                              )}
                            </strong>
                          </div>

                          <div
                            className="progress"
                            style={{
                              height: 10,
                              borderRadius: 999,
                            }}
                          >
                            <div
                              className="progress-bar"
                              style={{
                                width: `${percentual}%`,
                                borderRadius:
                                  999,
                              }}
                            />
                          </div>

                          <small className="text-secondary">
                            {percentual.toFixed(
                              0,
                            )}
                            % das despesas
                          </small>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            </div>

            <div className="col-12 col-xl-5">
              <div
                className="card border-0 shadow-sm mb-4"
                style={{
                  borderRadius: 22,
                  background:
                    "linear-gradient(135deg,#101828,#1d4ed8)",
                  color: "white",
                }}
              >
                <div className="card-body p-4">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <BrainCircuit size={24} />

                    <h4 className="fw-bold mb-0">
                      Análise IA
                    </h4>
                  </div>

                  {analise.alertas.length ===
                  0 ? (
                    <div
                      style={{
                        background:
                          "rgba(255,255,255,.12)",
                        padding: 16,
                        borderRadius: 14,
                      }}
                    >
                      Nenhum alerta relevante
                      neste mês.
                    </div>
                  ) : (
                    analise.alertas.map(
                      (
                        alerta,
                        indice,
                      ) => (
                        <div
                          key={`${alerta}-${indice}`}
                          style={{
                            background:
                              "rgba(255,255,255,.12)",
                            padding: 14,
                            borderRadius: 14,
                            marginTop: 10,
                          }}
                        >
                          {alerta}
                        </div>
                      ),
                    )
                  )}
                </div>
              </div>

              <div
                className="card border-0 shadow-sm"
                style={{
                  borderRadius: 22,
                }}
              >
                <div className="card-body p-4">
                  <h4 className="fw-bold mb-1">
                    Últimos gastos
                  </h4>

                  <p className="text-secondary mb-3">
                    Os lançamentos mais recentes
                    aparecem aqui.
                  </p>

                  {ultimosGastos.length ===
                  0 ? (
                    <p className="text-secondary mb-0">
                      Nenhum gasto encontrado.
                    </p>
                  ) : (
                    ultimosGastos.map(
                      (lancamento) => (
                        <div
                          key={lancamento.id}
                          className="d-flex justify-content-between align-items-start gap-3 py-3 border-bottom"
                        >
                          <div className="min-w-0">
                            <strong className="d-block text-truncate">
                              {
                                lancamento.descricao
                              }
                            </strong>

                            <small className="text-secondary">
                              {lancamento.categoriaNome ||
                                "Sem categoria"}
                            </small>
                          </div>

                          <div className="text-end flex-shrink-0">
                            <strong className="text-danger">
                              {moeda(
                                Number(
                                  lancamento.valorOriginal ||
                                    lancamento.valor ||
                                    0,
                                ),
                              )}
                            </strong>

                            <small className="d-block text-secondary">
                              {lancamento.pago
                                ? "Pago"
                                : Number(
                                      lancamento.valorPagoAcumulado ||
                                        0,
                                    ) > 0
                                  ? "Parcial"
                                  : "Em aberto"}
                            </small>
                          </div>
                        </div>
                      ),
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        .min-w-0 {
          min-width: 0;
        }
      `}</style>
    </LayoutApp>
  );
}
