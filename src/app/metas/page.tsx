"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Categoria, Lancamento, MetaMensal } from "@/lib/types";
import { mesAtual, moeda } from "@/lib/utils";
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
  Edit3,
  Loader2,
  Plus,
  Save,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

interface CategoriaFirestore extends Categoria {
  id: string;
}

interface LancamentoFirestore extends Lancamento {
  id: string;
}

interface MetaMensalFirestore extends MetaMensal {
  id: string;
  createdAt?: string;
  updatedAt?: string;
}

interface Mensagem {
  tipo: "sucesso" | "erro";
  texto: string;
}

export default function Metas() {
  const { user } = useAuth();

  const [mes, setMes] = useState(mesAtual());
  const [categorias, setCategorias] = useState<CategoriaFirestore[]>([]);
  const [metas, setMetas] = useState<MetaMensalFirestore[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoFirestore[]>([]);

  const [categoriaId, setCategoriaId] = useState("");
  const [limite, setLimite] = useState<number>(0);

  const [metaEditando, setMetaEditando] =
    useState<MetaMensalFirestore | null>(null);

  const [modalAberta, setModalAberta] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);

  useEffect(() => {
    if (!user) {
      setCategorias([]);
      return;
    }

    const consulta = query(
      collection(db, "categorias"),
      where("userId", "==", user.uid),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const dados = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        })) as CategoriaFirestore[];

        dados.sort((categoriaA, categoriaB) =>
          String(categoriaA.nome || "").localeCompare(
            String(categoriaB.nome || ""),
            "pt-BR",
          ),
        );

        setCategorias(dados);
      },
      (error) => {
        console.error("Erro ao carregar categorias:", error);

        setMensagem({
          tipo: "erro",
          texto: "Não foi possível carregar as categorias.",
        });
      },
    );
  }, [user]);

  useEffect(() => {
    if (!user) {
      setMetas([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);

    const consulta = query(
      collection(db, "metas"),
      where("userId", "==", user.uid),
      where("mes", "==", mes),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const dados = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        })) as MetaMensalFirestore[];

        dados.sort((metaA, metaB) =>
          String(metaA.categoriaNome || "").localeCompare(
            String(metaB.categoriaNome || ""),
            "pt-BR",
          ),
        );

        setMetas(dados);
        setCarregando(false);
      },
      (error) => {
        console.error("Erro ao carregar metas:", error);

        setMensagem({
          tipo: "erro",
          texto: "Não foi possível carregar as metas.",
        });

        setCarregando(false);
      },
    );
  }, [user, mes]);

  useEffect(() => {
    if (!user) {
      setLancamentos([]);
      return;
    }

    const consulta = query(
      collection(db, "lancamentos"),
      where("userId", "==", user.uid),
      where("mes", "==", mes),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const dados = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        })) as LancamentoFirestore[];

        setLancamentos(dados);
      },
      (error) => {
        console.error("Erro ao carregar lançamentos:", error);

        setMensagem({
          tipo: "erro",
          texto: "Não foi possível carregar os lançamentos do mês.",
        });
      },
    );
  }, [user, mes]);

  useEffect(() => {
    if (!mensagem) {
      return;
    }

    const temporizador = window.setTimeout(() => {
      setMensagem(null);
    }, 4000);

    return () => {
      window.clearTimeout(temporizador);
    };
  }, [mensagem]);

  useEffect(() => {
    if (!modalAberta) {
      return;
    }

    function fecharComEsc(evento: KeyboardEvent) {
      if (evento.key === "Escape" && !salvando) {
        fecharModal();
      }
    }

    document.addEventListener("keydown", fecharComEsc);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", fecharComEsc);
      document.body.style.overflow = "";
    };
  }, [modalAberta, salvando]);

  const resumoMetas = useMemo(() => {
    return metas.reduce(
      (resumo, meta) => {
        const gasto = calcularGastoMeta(meta);
        const limiteMeta = Number(meta.limite || 0);

        return {
          totalLimites: resumo.totalLimites + limiteMeta,
          totalGasto: resumo.totalGasto + gasto,
          ultrapassadas:
            resumo.ultrapassadas + (gasto > limiteMeta ? 1 : 0),
        };
      },
      {
        totalLimites: 0,
        totalGasto: 0,
        ultrapassadas: 0,
      },
    );
  }, [metas, lancamentos]);

  function calcularGastoMeta(meta: MetaMensalFirestore) {
    return lancamentos
      .filter((lancamento) => {
        const tipoValido =
          lancamento.tipo === "despesa" || lancamento.tipo === "cartao";

        const mesmaCategoria =
          lancamento.categoriaId === meta.categoriaId ||
          (!lancamento.categoriaId &&
            lancamento.categoriaNome === meta.categoriaNome);

        return tipoValido && mesmaCategoria;
      })
      .reduce(
        (total, lancamento) => total + Number(lancamento.valor || 0),
        0,
      );
  }

  function limparFormulario() {
    setCategoriaId("");
    setLimite(0);
    setMetaEditando(null);
  }

  function abrirNovaMeta() {
    limparFormulario();
    setModalAberta(true);
  }

  function abrirEdicao(meta: MetaMensalFirestore) {
    setMetaEditando(meta);
    setCategoriaId(meta.categoriaId || "");
    setLimite(Number(meta.limite || 0));
    setModalAberta(true);
  }

  function fecharModal() {
    if (salvando) {
      return;
    }

    setModalAberta(false);
    limparFormulario();
  }

  async function salvar(evento?: FormEvent<HTMLFormElement>) {
    evento?.preventDefault();

    if (!user) {
      setMensagem({
        tipo: "erro",
        texto: "Você precisa estar autenticado.",
      });
      return;
    }

    if (!categoriaId) {
      setMensagem({
        tipo: "erro",
        texto: "Selecione uma categoria.",
      });
      return;
    }

    if (!limite || Number(limite) <= 0) {
      setMensagem({
        tipo: "erro",
        texto: "Informe um limite mensal maior que zero.",
      });
      return;
    }

    const categoria = categorias.find((item) => item.id === categoriaId);

    if (!categoria) {
      setMensagem({
        tipo: "erro",
        texto: "A categoria selecionada não foi encontrada.",
      });
      return;
    }

    const metaDuplicada = metas.some(
      (meta) =>
        meta.id !== metaEditando?.id &&
        meta.categoriaId === categoriaId,
    );

    if (metaDuplicada) {
      setMensagem({
        tipo: "erro",
        texto: "Já existe uma meta para essa categoria neste mês.",
      });
      return;
    }

    try {
      setSalvando(true);

      const agora = new Date().toISOString();

      if (metaEditando) {
        await updateDoc(doc(db, "metas", metaEditando.id), {
          categoriaId,
          categoriaNome: categoria.nome || "Categoria",
          limite: Number(limite),
          updatedAt: agora,
        });

        setMensagem({
          tipo: "sucesso",
          texto: "Meta atualizada com sucesso.",
        });
      } else {
        await addDoc(collection(db, "metas"), {
          categoriaId,
          categoriaNome: categoria.nome || "Categoria",
          mes,
          limite: Number(limite),
          userId: user.uid,
          createdAt: agora,
          updatedAt: agora,
        });

        setMensagem({
          tipo: "sucesso",
          texto: "Meta cadastrada com sucesso.",
        });
      }

      setModalAberta(false);
      limparFormulario();
    } catch (error) {
      console.error("Erro ao salvar meta:", error);

      setMensagem({
        tipo: "erro",
        texto: metaEditando
          ? "Não foi possível atualizar a meta."
          : "Não foi possível cadastrar a meta.",
      });
    } finally {
      setSalvando(false);
    }
  }

  async function excluirMeta(meta: MetaMensalFirestore) {
    const confirmado = window.confirm(
      `Deseja excluir a meta da categoria "${meta.categoriaNome}"?`,
    );

    if (!confirmado) {
      return;
    }

    try {
      setExcluindoId(meta.id);

      await deleteDoc(doc(db, "metas", meta.id));

      setMensagem({
        tipo: "sucesso",
        texto: "Meta excluída com sucesso.",
      });
    } catch (error) {
      console.error("Erro ao excluir meta:", error);

      setMensagem({
        tipo: "erro",
        texto: "Não foi possível excluir a meta.",
      });
    } finally {
      setExcluindoId(null);
    }
  }

  function classeBarra(percentual: number) {
    if (percentual >= 100) {
      return "bg-danger";
    }

    if (percentual >= 80) {
      return "bg-warning";
    }

    return "bg-success";
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-end gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Metas mensais</h1>

            <p className="text-secondary mb-0">
              Defina limites por categoria para controlar seus gastos.
            </p>
          </div>

          <div className="d-flex flex-column flex-sm-row align-items-sm-end gap-2">
            <div>
              <label
                htmlFor="mes-metas"
                className="form-label fw-semibold mb-1"
              >
                Mês das metas
              </label>

              <input
                id="mes-metas"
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

            <button
              type="button"
              className="btn btn-primary d-inline-flex align-items-center justify-content-center gap-2"
              onClick={abrirNovaMeta}
              disabled={categorias.length === 0}
              title={
                categorias.length === 0
                  ? "Cadastre uma categoria antes de criar uma meta"
                  : "Cadastrar nova meta"
              }
              style={{
                minHeight: 44,
                borderRadius: 12,
                paddingInline: 18,
              }}
            >
              <Plus size={18} />
              Nova meta
            </button>
          </div>
        </div>

        {mensagem && (
          <div
            className={`alert ${
              mensagem.tipo === "sucesso"
                ? "alert-success"
                : "alert-danger"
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

        <div className="row g-3 mb-4">
          <div className="col-12 col-md-4">
            <div
              className="card border-0 shadow-sm h-100"
              style={{ borderRadius: 20 }}
            >
              <div className="card-body p-4">
                <span className="text-secondary fw-semibold">
                  Total planejado
                </span>

                <h3 className="fw-bold mt-2 mb-0">
                  {moeda(resumoMetas.totalLimites)}
                </h3>
              </div>
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div
              className="card border-0 shadow-sm h-100"
              style={{ borderRadius: 20 }}
            >
              <div className="card-body p-4">
                <span className="text-secondary fw-semibold">
                  Total gasto
                </span>

                <h3 className="fw-bold mt-2 mb-0">
                  {moeda(resumoMetas.totalGasto)}
                </h3>
              </div>
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div
              className="card border-0 shadow-sm h-100"
              style={{ borderRadius: 20 }}
            >
              <div className="card-body p-4">
                <span className="text-secondary fw-semibold">
                  Metas ultrapassadas
                </span>

                <h3
                  className={`fw-bold mt-2 mb-0 ${
                    resumoMetas.ultrapassadas > 0
                      ? "text-danger"
                      : "text-success"
                  }`}
                >
                  {resumoMetas.ultrapassadas}
                </h3>
              </div>
            </div>
          </div>
        </div>

        {carregando ? (
          <div
            className="card border-0 shadow-sm"
            style={{ borderRadius: 20 }}
          >
            <div className="card-body text-center py-5">
              <Loader2 size={32} className="spin-icon text-primary" />

              <p className="text-secondary mt-3 mb-0">
                Carregando metas...
              </p>
            </div>
          </div>
        ) : metas.length === 0 ? (
          <div
            className="card border-0 shadow-sm"
            style={{ borderRadius: 20 }}
          >
            <div className="card-body text-center py-5">
              <Target size={48} className="text-secondary mb-3" />

              <h5 className="fw-bold">Nenhuma meta cadastrada</h5>

              <p className="text-secondary mb-3">
                Defina um limite mensal por categoria para acompanhar seus
                gastos.
              </p>

              <button
                type="button"
                className="btn btn-primary d-inline-flex align-items-center gap-2"
                onClick={abrirNovaMeta}
                disabled={categorias.length === 0}
                style={{ borderRadius: 12 }}
              >
                <Plus size={18} />
                Nova meta
              </button>
            </div>
          </div>
        ) : (
          <div className="row g-3">
            {metas.map((meta) => {
              const gasto = calcularGastoMeta(meta);
              const limiteMeta = Math.max(Number(meta.limite || 0), 1);
              const percentualReal = (gasto / limiteMeta) * 100;
              const percentualBarra = Math.min(100, percentualReal);
              const restante = Number(meta.limite || 0) - gasto;
              const ultrapassada = gasto > Number(meta.limite || 0);

              return (
                <div className="col-12 col-lg-6" key={meta.id}>
                  <div
                    className="card border-0 shadow-sm h-100"
                    style={{ borderRadius: 20 }}
                  >
                    <div className="card-body p-4">
                      <div className="d-flex justify-content-between align-items-start gap-3 mb-3">
                        <div className="d-flex align-items-center gap-3 min-w-0">
                          <div
                            className="d-flex align-items-center justify-content-center flex-shrink-0"
                            style={{
                              width: 46,
                              height: 46,
                              borderRadius: 14,
                              backgroundColor: ultrapassada
                                ? "rgba(220, 53, 69, 0.1)"
                                : "rgba(13, 110, 253, 0.1)",
                              color: ultrapassada
                                ? "#dc3545"
                                : "#0d6efd",
                            }}
                          >
                            <Target size={22} />
                          </div>

                          <div className="min-w-0">
                            <h5
                              className="fw-bold mb-1 text-truncate"
                              title={meta.categoriaNome}
                            >
                              {meta.categoriaNome}
                            </h5>

                            <small className="text-secondary">
                              Limite mensal de {moeda(meta.limite)}
                            </small>
                          </div>
                        </div>

                        <div className="d-flex align-items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary d-flex align-items-center justify-content-center"
                            title="Editar meta"
                            aria-label={`Editar meta ${meta.categoriaNome}`}
                            onClick={() => abrirEdicao(meta)}
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 10,
                            }}
                          >
                            <Edit3 size={17} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger d-flex align-items-center justify-content-center"
                            title="Excluir meta"
                            aria-label={`Excluir meta ${meta.categoriaNome}`}
                            onClick={() => excluirMeta(meta)}
                            disabled={excluindoId === meta.id}
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 10,
                            }}
                          >
                            {excluindoId === meta.id ? (
                              <Loader2
                                size={17}
                                className="spin-icon"
                              />
                            ) : (
                              <Trash2 size={17} />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="d-flex justify-content-between gap-3 mb-2">
                        <span className="text-secondary">
                          Gasto no mês
                        </span>

                        <strong
                          className={
                            ultrapassada ? "text-danger" : "text-dark"
                          }
                        >
                          {moeda(gasto)}
                        </strong>
                      </div>

                      <div
                        className="progress"
                        style={{
                          height: 10,
                          borderRadius: 999,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          className={`progress-bar ${classeBarra(
                            percentualReal,
                          )}`}
                          role="progressbar"
                          aria-valuenow={percentualBarra}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          style={{
                            width: `${percentualBarra}%`,
                            borderRadius: 999,
                          }}
                        />
                      </div>

                      <div className="d-flex justify-content-between mt-2">
                        <small className="text-secondary">
                          {percentualReal.toFixed(0)}% utilizado
                        </small>

                        <small
                          className={
                            ultrapassada
                              ? "text-danger fw-semibold"
                              : "text-success fw-semibold"
                          }
                        >
                          {ultrapassada
                            ? `Ultrapassou ${moeda(Math.abs(restante))}`
                            : `Restam ${moeda(restante)}`}
                        </small>
                      </div>

                      {ultrapassada && (
                        <div className="alert alert-danger mt-3 mb-0">
                          Meta ultrapassada em{" "}
                          <strong>
                            {moeda(
                              gasto - Number(meta.limite || 0),
                            )}
                          </strong>
                          .
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalAberta && (
        <div
          className="modal-backdrop-custom"
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) {
              fecharModal();
            }
          }}
        >
          <div
            className="modal-card-custom"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-modal-meta"
          >
            <div className="d-flex justify-content-between align-items-start gap-3 p-4 border-bottom">
              <div>
                <h5 id="titulo-modal-meta" className="fw-bold mb-1">
                  {metaEditando ? "Editar meta" : "Nova meta"}
                </h5>

                <small className="text-secondary">
                  Defina uma categoria e o limite de gastos para o mês
                  selecionado.
                </small>
              </div>

              <button
                type="button"
                className="btn btn-light border d-flex align-items-center justify-content-center flex-shrink-0"
                onClick={fecharModal}
                disabled={salvando}
                aria-label="Fechar modal"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={salvar}>
              <div className="p-4">
                <div className="mb-3">
                  <label
                    htmlFor="categoria-meta"
                    className="form-label fw-semibold"
                  >
                    Categoria
                  </label>

                  <select
                    id="categoria-meta"
                    className="form-select"
                    value={categoriaId}
                    onChange={(evento) =>
                      setCategoriaId(evento.target.value)
                    }
                    disabled={salvando}
                    autoFocus
                    style={{
                      minHeight: 44,
                      borderRadius: 12,
                    }}
                  >
                    <option value="">Selecione uma categoria</option>

                    {categorias.map((categoria) => (
                      <option
                        key={categoria.id}
                        value={categoria.id}
                      >
                        {categoria.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mb-3">
                  <label
                    htmlFor="limite-meta"
                    className="form-label fw-semibold"
                  >
                    Limite mensal
                  </label>

                  <div className="input-group">
                    <span className="input-group-text">R$</span>

                    <input
                      id="limite-meta"
                      className="form-control"
                      type="number"
                      min={0.01}
                      step={0.01}
                      placeholder="Ex.: 800,00"
                      value={limite}
                      onChange={(evento) =>
                        setLimite(Number(evento.target.value))
                      }
                      disabled={salvando}
                      style={{
                        minHeight: 44,
                        borderRadius: "0 12px 12px 0",
                      }}
                    />
                  </div>
                </div>

                <div
                  className="rounded-3 p-3"
                  style={{ backgroundColor: "#f8fafc" }}
                >
                  <small className="text-secondary d-block">
                    Mês selecionado
                  </small>

                  <strong>{mes}</strong>
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2 p-4 border-top">
                <button
                  type="button"
                  className="btn btn-light border"
                  onClick={fecharModal}
                  disabled={salvando}
                  style={{ borderRadius: 11 }}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="btn btn-primary d-inline-flex align-items-center justify-content-center gap-2"
                  disabled={salvando}
                  style={{
                    minWidth: 130,
                    borderRadius: 11,
                  }}
                >
                  {salvando ? (
                    <Loader2 size={18} className="spin-icon" />
                  ) : metaEditando ? (
                    <Save size={18} />
                  ) : (
                    <Plus size={18} />
                  )}

                  {salvando
                    ? "Salvando..."
                    : metaEditando
                      ? "Salvar alterações"
                      : "Cadastrar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx>{`
        .modal-backdrop-custom {
          position: fixed;
          inset: 0;
          z-index: 1055;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(15, 23, 42, 0.58);
          backdrop-filter: blur(3px);
        }

        .modal-card-custom {
          width: 100%;
          max-width: 560px;
          max-height: calc(100vh - 40px);
          overflow-y: auto;
          background: #ffffff;
          border-radius: 22px;
          box-shadow: 0 24px 70px rgba(15, 23, 42, 0.25);
          animation: modalEntrada 0.18s ease-out;
        }

        .spin-icon {
          animation: spin 0.8s linear infinite;
        }

        .min-w-0 {
          min-width: 0;
        }

        @keyframes modalEntrada {
          from {
            opacity: 0;
            transform: translateY(10px) scale(0.985);
          }

          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 575px) {
          .modal-backdrop-custom {
            align-items: flex-end;
            padding: 0;
          }

          .modal-card-custom {
            max-height: 92vh;
            border-radius: 22px 22px 0 0;
          }
        }
      `}</style>
    </LayoutApp>
  );
}