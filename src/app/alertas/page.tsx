"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Lancamento, MetaMensal } from "@/lib/types";
import { gerarAnaliseIA, mesAtual, moeda } from "@/lib/utils";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  CircleDollarSign,
  Lightbulb,
  Loader2,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

interface LancamentoFirestore extends Lancamento {
  id: string;
}

interface MetaMensalFirestore extends MetaMensal {
  id: string;
}

interface Mensagem {
  tipo: "erro" | "aviso";
  texto: string;
}

type NivelAlerta = "critico" | "atencao" | "positivo";

interface AlertaClassificado {
  id: string;
  texto: string;
  nivel: NivelAlerta;
}

interface RankingItem {
  nome: string;
  valor: number;
}

export default function Alertas() {
  const { user } = useAuth();

  const [mes, setMes] = useState(mesAtual());
  const [lancamentos, setLancamentos] = useState<LancamentoFirestore[]>([]);
  const [metas, setMetas] = useState<MetaMensalFirestore[]>([]);

  const [carregandoLancamentos, setCarregandoLancamentos] = useState(true);
  const [carregandoMetas, setCarregandoMetas] = useState(true);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);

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
        const dados = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        })) as LancamentoFirestore[];

        setLancamentos(dados);
        setCarregandoLancamentos(false);
      },
      (error) => {
        console.error("Erro ao carregar lançamentos:", error);

        setMensagem({
          tipo: "erro",
          texto: "Não foi possível carregar os lançamentos deste mês.",
        });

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
        const dados = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        })) as MetaMensalFirestore[];

        setMetas(dados);
        setCarregandoMetas(false);
      },
      (error) => {
        console.error("Erro ao carregar metas:", error);

        setMensagem({
          tipo: "erro",
          texto: "Não foi possível carregar as metas deste mês.",
        });

        setMetas([]);
        setCarregandoMetas(false);
      },
    );

    return cancelar;
  }, [user, mes]);

  useEffect(() => {
    if (!mensagem) {
      return;
    }

    const temporizador = window.setTimeout(() => {
      setMensagem(null);
    }, 5000);

    return () => {
      window.clearTimeout(temporizador);
    };
  }, [mensagem]);

  const carregando = carregandoLancamentos || carregandoMetas;

  const analise = useMemo(() => {
    try {
      return gerarAnaliseIA(lancamentos, metas);
    } catch (error) {
      console.error("Erro ao gerar análise:", error);

      return {
        totalDespesas: 0,
        totalReceitas: 0,
        saldo: 0,
        ranking: [] as Array<[string, number]>,
        alertas: [] as string[],
      };
    }
  }, [lancamentos, metas]);

  const totalDespesas = Number(analise?.totalDespesas || 0);
  const totalReceitas = Number(
    "totalReceitas" in analise ? analise.totalReceitas || 0 : 0,
  );

  const saldoCalculado = useMemo(() => {
    if ("saldo" in analise && typeof analise.saldo === "number") {
      return analise.saldo;
    }

    return totalReceitas - totalDespesas;
  }, [analise, totalReceitas, totalDespesas]);

  const ranking = useMemo<RankingItem[]>(() => {
    const dados = Array.isArray(analise?.ranking)
      ? analise.ranking
      : [];

    return dados
      .map((item) => ({
        nome: String(item?.[0] || "Sem categoria"),
        valor: Number(item?.[1] || 0),
      }))
      .filter((item) => item.valor > 0)
      .sort((itemA, itemB) => itemB.valor - itemA.valor);
  }, [analise]);

  const maiorCategoria = ranking[0];

  const alertasClassificados = useMemo<AlertaClassificado[]>(() => {
    const alertasBase = Array.isArray(analise?.alertas)
      ? analise.alertas
      : [];

    return alertasBase.map((textoOriginal, indice) => {
      const texto = String(textoOriginal || "").trim();
      const normalizado = texto.toLocaleLowerCase("pt-BR");

      let nivel: NivelAlerta = "atencao";

      if (
        normalizado.includes("ultrapass") ||
        normalizado.includes("acima") ||
        normalizado.includes("alto") ||
        normalizado.includes("excesso") ||
        normalizado.includes("risco") ||
        normalizado.includes("negativo")
      ) {
        nivel = "critico";
      } else if (
        normalizado.includes("bom") ||
        normalizado.includes("parabéns") ||
        normalizado.includes("econom") ||
        normalizado.includes("positivo") ||
        normalizado.includes("controlado")
      ) {
        nivel = "positivo";
      }

      return {
        id: `${nivel}-${indice}-${texto.slice(0, 30)}`,
        texto,
        nivel,
      };
    });
  }, [analise]);

  const metasUltrapassadas = useMemo(() => {
    return metas.filter((meta) => {
      const gasto = lancamentos
        .filter((lancamento) => {
          const tipoValido =
            lancamento.tipo === "despesa" ||
            lancamento.tipo === "cartao";

          const mesmaCategoria =
            lancamento.categoriaId === meta.categoriaId ||
            (!lancamento.categoriaId &&
              lancamento.categoriaNome === meta.categoriaNome);

          return tipoValido && mesmaCategoria;
        })
        .reduce(
          (total, lancamento) =>
            total + Number(lancamento.valor || 0),
          0,
        );

      return gasto > Number(meta.limite || 0);
    }).length;
  }, [metas, lancamentos]);

  const percentualMaiorCategoria = useMemo(() => {
    if (!maiorCategoria || totalDespesas <= 0) {
      return 0;
    }

    return Math.round(
      (maiorCategoria.valor / Math.max(totalDespesas, 1)) * 100,
    );
  }, [maiorCategoria, totalDespesas]);

  function corSaldo() {
    if (saldoCalculado > 0) {
      return "text-success";
    }

    if (saldoCalculado < 0) {
      return "text-danger";
    }

    return "text-secondary";
  }

  function configuracaoAlerta(nivel: NivelAlerta) {
    if (nivel === "critico") {
      return {
        titulo: "Alerta crítico",
        icone: <AlertCircle size={22} />,
        classeIcone: "text-danger",
        fundoIcone: "rgba(220, 53, 69, 0.1)",
        borda: "#dc3545",
      };
    }

    if (nivel === "positivo") {
      return {
        titulo: "Ponto positivo",
        icone: <CheckCircle2 size={22} />,
        classeIcone: "text-success",
        fundoIcone: "rgba(25, 135, 84, 0.1)",
        borda: "#198754",
      };
    }

    return {
      titulo: "Ponto de atenção",
      icone: <TriangleAlert size={22} />,
      classeIcone: "text-warning",
      fundoIcone: "rgba(255, 193, 7, 0.14)",
      borda: "#ffc107",
    };
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-end gap-3 mb-4">
          <div>
            <div className="d-flex align-items-center gap-2 mb-1">
              <BrainCircuit size={30} className="text-primary" />

              <h1 className="fw-bold mb-0">Alertas com IA</h1>
            </div>

            <p className="text-secondary mb-0">
              Diagnóstico automático dos seus gastos e pontos de atenção.
            </p>
          </div>

          <div>
            <label
              htmlFor="mes-alertas"
              className="form-label fw-semibold mb-1"
            >
              Mês da análise
            </label>

            <input
              id="mes-alertas"
              type="month"
              className="form-control"
              value={mes}
              onChange={(evento) => setMes(evento.target.value)}
              style={{
                minWidth: 190,
                minHeight: 44,
                borderRadius: 12,
              }}
            />
          </div>
        </div>

        {mensagem && (
          <div
            className={`alert ${
              mensagem.tipo === "erro"
                ? "alert-danger"
                : "alert-warning"
            } alert-dismissible fade show`}
          >
            {mensagem.texto}

            <button
              type="button"
              className="btn-close"
              onClick={() => setMensagem(null)}
              aria-label="Fechar"
            />
          </div>
        )}

        {carregando ? (
          <div
            className="card border-0 shadow-sm"
            style={{ borderRadius: 22 }}
          >
            <div className="card-body text-center py-5">
              <Loader2 size={36} className="spin-icon text-primary" />

              <h5 className="fw-bold mt-3 mb-1">
                Analisando seus dados
              </h5>

              <p className="text-secondary mb-0">
                Carregando lançamentos, metas e indicadores do mês.
              </p>
            </div>
          </div>
        ) : lancamentos.length === 0 ? (
          <div
            className="card border-0 shadow-sm"
            style={{ borderRadius: 22 }}
          >
            <div className="card-body text-center py-5">
              <WalletCards
                size={50}
                className="text-secondary mb-3"
              />

              <h5 className="fw-bold">
                Nenhum lançamento encontrado
              </h5>

              <p className="text-secondary mb-0">
                Cadastre receitas, despesas ou compras no cartão para
                gerar a análise deste mês.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="row g-3 mb-4">
              <div className="col-12 col-md-6 col-xl-3">
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 20 }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start gap-3">
                      <div>
                        <span className="text-secondary fw-semibold">
                          Despesas
                        </span>

                        <h3 className="fw-bold mt-2 mb-0 text-danger">
                          {moeda(totalDespesas)}
                        </h3>
                      </div>

                      <div
                        className="d-flex align-items-center justify-content-center"
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 13,
                          backgroundColor: "rgba(220, 53, 69, 0.1)",
                          color: "#dc3545",
                        }}
                      >
                        <TrendingDown size={22} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 20 }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start gap-3">
                      <div>
                        <span className="text-secondary fw-semibold">
                          Receitas
                        </span>

                        <h3 className="fw-bold mt-2 mb-0 text-success">
                          {moeda(totalReceitas)}
                        </h3>
                      </div>

                      <div
                        className="d-flex align-items-center justify-content-center"
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 13,
                          backgroundColor: "rgba(25, 135, 84, 0.1)",
                          color: "#198754",
                        }}
                      >
                        <TrendingUp size={22} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 20 }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start gap-3">
                      <div>
                        <span className="text-secondary fw-semibold">
                          Saldo do mês
                        </span>

                        <h3 className={`fw-bold mt-2 mb-0 ${corSaldo()}`}>
                          {moeda(saldoCalculado)}
                        </h3>
                      </div>

                      <div
                        className="d-flex align-items-center justify-content-center"
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 13,
                          backgroundColor: "rgba(13, 110, 253, 0.1)",
                          color: "#0d6efd",
                        }}
                      >
                        <CircleDollarSign size={22} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 20 }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start gap-3">
                      <div>
                        <span className="text-secondary fw-semibold">
                          Metas ultrapassadas
                        </span>

                        <h3
                          className={`fw-bold mt-2 mb-0 ${
                            metasUltrapassadas > 0
                              ? "text-danger"
                              : "text-success"
                          }`}
                        >
                          {metasUltrapassadas}
                        </h3>
                      </div>

                      <div
                        className="d-flex align-items-center justify-content-center"
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 13,
                          backgroundColor:
                            metasUltrapassadas > 0
                              ? "rgba(220, 53, 69, 0.1)"
                              : "rgba(25, 135, 84, 0.1)",
                          color:
                            metasUltrapassadas > 0
                              ? "#dc3545"
                              : "#198754",
                        }}
                      >
                        <Target size={22} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {maiorCategoria && (
              <div
                className="card border-0 shadow-sm mb-4"
                style={{
                  borderRadius: 24,
                  background:
                    "linear-gradient(135deg, #312e81, #2563eb)",
                  color: "white",
                  overflow: "hidden",
                }}
              >
                <div className="card-body p-4 p-lg-5">
                  <div className="row align-items-center g-4">
                    <div className="col-12 col-lg-8">
                      <BrainCircuit size={38} />

                      <span
                        className="d-block mt-3 mb-2"
                        style={{
                          opacity: 0.85,
                          fontWeight: 700,
                          letterSpacing: 0.4,
                          textTransform: "uppercase",
                          fontSize: 12,
                        }}
                      >
                        Principal diagnóstico do mês
                      </span>

                      <h2 className="fw-bold mb-3">
                        Você mais gastou em {maiorCategoria.nome}
                      </h2>

                      <p className="mb-0" style={{ opacity: 0.9 }}>
                        O total foi de{" "}
                        <strong>{moeda(maiorCategoria.valor)}</strong>,
                        equivalente a{" "}
                        <strong>{percentualMaiorCategoria}%</strong> das
                        despesas do mês.
                      </p>
                    </div>

                    <div className="col-12 col-lg-4">
                      <div
                        className="p-4"
                        style={{
                          borderRadius: 18,
                          backgroundColor: "rgba(255,255,255,0.12)",
                          border: "1px solid rgba(255,255,255,0.16)",
                        }}
                      >
                        <span style={{ opacity: 0.85 }}>
                          Participação nas despesas
                        </span>

                        <div
                          className="fw-bold mt-2"
                          style={{ fontSize: 38 }}
                        >
                          {percentualMaiorCategoria}%
                        </div>

                        <div
                          className="progress mt-3"
                          style={{
                            height: 9,
                            borderRadius: 999,
                            backgroundColor: "rgba(255,255,255,0.2)",
                          }}
                        >
                          <div
                            className="progress-bar bg-light"
                            style={{
                              width: `${Math.min(
                                100,
                                percentualMaiorCategoria,
                              )}%`,
                              borderRadius: 999,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="row g-4">
              <div className="col-12 col-xl-7">
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 22 }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex align-items-center gap-2 mb-3">
                      <Lightbulb size={22} className="text-warning" />

                      <h4 className="fw-bold mb-0">
                        Diagnóstico e alertas
                      </h4>
                    </div>

                    {alertasClassificados.length === 0 ? (
                      <div
                        className="text-center py-5"
                        style={{ color: "#64748b" }}
                      >
                        <CheckCircle2
                          size={42}
                          className="text-success mb-3"
                        />

                        <h6 className="fw-bold text-dark">
                          Nenhum alerta relevante
                        </h6>

                        <p className="mb-0">
                          Não foram encontrados pontos críticos nos dados
                          deste mês.
                        </p>
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-3">
                        {alertasClassificados.map((alerta) => {
                          const configuracao = configuracaoAlerta(
                            alerta.nivel,
                          );

                          return (
                            <div
                              key={alerta.id}
                              className="d-flex gap-3 p-3"
                              style={{
                                borderRadius: 16,
                                borderLeft: `4px solid ${configuracao.borda}`,
                                backgroundColor: "#f8fafc",
                              }}
                            >
                              <div
                                className={`d-flex align-items-center justify-content-center flex-shrink-0 ${configuracao.classeIcone}`}
                                style={{
                                  width: 42,
                                  height: 42,
                                  borderRadius: 12,
                                  backgroundColor:
                                    configuracao.fundoIcone,
                                }}
                              >
                                {configuracao.icone}
                              </div>

                              <div>
                                <strong>{configuracao.titulo}</strong>

                                <p className="mb-0 mt-1 text-secondary">
                                  {alerta.texto}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="col-12 col-xl-5">
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 22 }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-center gap-3 mb-3">
                      <div>
                        <h4 className="fw-bold mb-1">
                          Ranking completo
                        </h4>

                        <small className="text-secondary">
                          Categorias com maior gasto no mês.
                        </small>
                      </div>

                      <RefreshCw size={20} className="text-secondary" />
                    </div>

                    {ranking.length === 0 ? (
                      <div className="text-center py-5 text-secondary">
                        Nenhuma despesa categorizada encontrada.
                      </div>
                    ) : (
                      <div className="d-flex flex-column">
                        {ranking.map((item, indice) => {
                          const percentual =
                            totalDespesas > 0
                              ? Math.round(
                                  (item.valor / totalDespesas) * 100,
                                )
                              : 0;

                          return (
                            <div
                              key={`${item.nome}-${indice}`}
                              className="py-3 border-bottom"
                            >
                              <div className="d-flex justify-content-between align-items-center gap-3 mb-2">
                                <div className="d-flex align-items-center gap-2 min-w-0">
                                  <span
                                    className="d-inline-flex align-items-center justify-content-center flex-shrink-0 fw-bold"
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

                                  <span
                                    className="fw-semibold text-truncate"
                                    title={item.nome}
                                  >
                                    {item.nome}
                                  </span>
                                </div>

                                <strong>{moeda(item.valor)}</strong>
                              </div>

                              <div
                                className="progress"
                                style={{
                                  height: 7,
                                  borderRadius: 999,
                                }}
                              >
                                <div
                                  className="progress-bar"
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      percentual,
                                    )}%`,
                                    borderRadius: 999,
                                  }}
                                />
                              </div>

                              <small className="text-secondary">
                                {percentual}% das despesas
                              </small>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {metas.length === 0 && (
              <div
                className="alert alert-warning d-flex align-items-start gap-3 mt-4 mb-0"
                style={{ borderRadius: 16 }}
              >
                <Target size={22} className="flex-shrink-0 mt-1" />

                <div>
                  <strong>Nenhuma meta cadastrada para este mês.</strong>

                  <div className="mt-1">
                    Cadastre metas mensais para que a análise identifique
                    automaticamente categorias acima do limite.
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <style jsx>{`
        .spin-icon {
          animation: spin 0.8s linear infinite;
        }

        .min-w-0 {
          min-width: 0;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </LayoutApp>
  );
}