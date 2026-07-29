"use client";

import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  Cartao,
  Categoria,
  Lancamento,
  TipoLancamento,
} from "@/lib/types";
import { hoje } from "@/lib/utils";
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { Loader2, Save, X } from "lucide-react";
import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

export type LancamentoDetalhado =
  Lancamento & {
    valorOriginal?: number;
    valorPagoAcumulado?: number;
    pagamentoParcial?: boolean;
    partePaga?: boolean;
    lancamentoOrigemId?: string;
    dataVencimento?: string;
    dataPagamento?: string;
    ultimoPagamentoEm?: string;
    recorrenciaId?: string;
    recorrenciaIndice?: number;
    recorrenciaTotal?: number;
    descricaoBase?: string;
    contaNome?: string;
    formaPagamento?: string;
    ultimaContaPagamentoNome?: string;
    ultimaFormaPagamento?: string;
  };

type Props = {
  aberta: boolean;
  modo: "novo" | "editar";
  lancamento?: LancamentoDetalhado | null;
  fechar: () => void;
  aoSalvar?: () => void;
};

type Formulario = {
  descricao: string;
  valor: number;
  tipo: TipoLancamento;
  categoriaId: string;
  cartaoId: string;
  dataVencimento: string;
  observacao: string;
  recorrente: boolean;
  quantidadeMeses: number;
};

const INICIAL: Formulario = {
  descricao: "",
  valor: 0,
  tipo: "despesa",
  categoriaId: "",
  cartaoId: "",
  dataVencimento: hoje(),
  observacao: "",
  recorrente: false,
  quantidadeMeses: 12,
};

function adicionarMeses(
  dataInicial: string,
  quantidadeMeses: number,
) {
  const [ano, mes, dia] = dataInicial
    .split("-")
    .map(Number);

  return Array.from(
    {
      length: Math.max(
        1,
        quantidadeMeses,
      ),
    },
    (_, indice) => {
      const data = new Date(
        ano,
        mes - 1 + indice,
        1,
      );

      const ultimoDiaDoMes =
        new Date(
          data.getFullYear(),
          data.getMonth() + 1,
          0,
        ).getDate();

      const diaSeguro = Math.min(
        dia,
        ultimoDiaDoMes,
      );

      const dataFinal = new Date(
        data.getFullYear(),
        data.getMonth(),
        diaSeguro,
      );

      const anoFinal =
        dataFinal.getFullYear();

      const mesFinal = String(
        dataFinal.getMonth() + 1,
      ).padStart(2, "0");

      const diaFinal = String(
        dataFinal.getDate(),
      ).padStart(2, "0");

      return {
        indice: indice + 1,
        data: `${anoFinal}-${mesFinal}-${diaFinal}`,
        mes: `${anoFinal}-${mesFinal}`,
      };
    },
  );
}

function gerarIdRecorrencia() {
  return `rec_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function removerIdentificacaoRecorrencia(
  descricao: string,
) {
  return descricao
    .replace(/\s+\(\d+\/\d+\)\s*$/, "")
    .trim();
}

export default function ModalLancamento({
  aberta,
  modo,
  lancamento,
  fechar,
  aoSalvar,
}: Props) {
  const { user } = useAuth();

  const [
    categorias,
    setCategorias,
  ] = useState<Categoria[]>([]);

  const [cartoes, setCartoes] =
    useState<Cartao[]>([]);

  const [formulario, setFormulario] =
    useState<Formulario>(INICIAL);

  const [salvando, setSalvando] =
    useState(false);

  const [erro, setErro] =
    useState("");

  useEffect(() => {
    if (!user || !aberta) return;

    const filtro = where(
      "userId",
      "==",
      user.uid,
    );

    const unsubscribeCategorias =
      onSnapshot(
        query(
          collection(db, "categorias"),
          filtro,
        ),
        (snapshot) => {
          setCategorias(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as Categoria[],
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
      unsubscribeCategorias();
      unsubscribeCartoes();
    };
  }, [user, aberta]);

  useEffect(() => {
    if (!aberta) return;

    setErro("");

    if (
      modo === "editar" &&
      lancamento
    ) {
      setFormulario({
        descricao:
          lancamento.descricaoBase ||
          removerIdentificacaoRecorrencia(
            lancamento.descricao,
          ),
        valor: Number(
          lancamento.valorOriginal ||
            lancamento.valor ||
            0,
        ),
        tipo: lancamento.tipo,
        categoriaId:
          lancamento.categoriaId || "",
        cartaoId:
          lancamento.cartaoId || "",
        dataVencimento:
          lancamento.dataVencimento ||
          lancamento.data ||
          hoje(),
        observacao:
          lancamento.observacao || "",
        recorrente: false,
        quantidadeMeses: 12,
      });

      return;
    }

    setFormulario({
      ...INICIAL,
      dataVencimento: hoje(),
    });
  }, [aberta, modo, lancamento]);

  const categoriasDisponiveis =
    useMemo(
      () =>
        categorias
          .filter((categoria) => {
            if (
              formulario.tipo ===
              "receita"
            ) {
              return (
                categoria.tipo ===
                  "receita" ||
                categoria.tipo === "ambos"
              );
            }

            return (
              categoria.tipo ===
                "despesa" ||
              categoria.tipo === "ambos"
            );
          })
          .sort((a, b) =>
            a.nome.localeCompare(b.nome),
          ),
      [categorias, formulario.tipo],
    );

  function atualizar<
    K extends keyof Formulario,
  >(
    campo: K,
    valor: Formulario[K],
  ) {
    setFormulario((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));
  }

  function validar() {
    if (
      !formulario.descricao.trim()
    ) {
      throw new Error(
        "Informe a descrição.",
      );
    }

    if (
      Number(formulario.valor) <= 0
    ) {
      throw new Error(
        "Informe um valor válido.",
      );
    }

    if (!formulario.categoriaId) {
      throw new Error(
        "Selecione a categoria.",
      );
    }

    if (
      !formulario.dataVencimento
    ) {
      throw new Error(
        "Informe a data do vencimento.",
      );
    }

    if (
      formulario.tipo === "cartao" &&
      !formulario.cartaoId
    ) {
      throw new Error(
        "Selecione o cartão.",
      );
    }

    if (
      formulario.recorrente &&
      (formulario.quantidadeMeses <
        2 ||
        formulario.quantidadeMeses >
          60)
    ) {
      throw new Error(
        "A recorrência deve ter entre 2 e 60 meses.",
      );
    }
  }

  async function salvarNovo() {
    if (!user) {
      throw new Error(
        "Usuário não autenticado.",
      );
    }

    const categoria =
      categorias.find(
        (item) =>
          item.id ===
          formulario.categoriaId,
      );

    const cartao = cartoes.find(
      (item) =>
        item.id === formulario.cartaoId,
    );

    const recorrenciaId =
      formulario.recorrente
        ? gerarIdRecorrencia()
        : "";

    const meses =
      formulario.recorrente
        ? adicionarMeses(
            formulario.dataVencimento,
            formulario.quantidadeMeses,
          )
        : [
            {
              indice: 1,
              data:
                formulario.dataVencimento,
              mes: formulario.dataVencimento.slice(
                0,
                7,
              ),
            },
          ];

    const batch = writeBatch(db);
    const agora =
      new Date().toISOString();

    meses.forEach((mesRecorrencia) => {
      const referencia = doc(
        collection(db, "lancamentos"),
      );

      batch.set(referencia, {
        userId: user.uid,

        descricao:
          formulario.recorrente
            ? `${formulario.descricao.trim()} (${mesRecorrencia.indice}/${meses.length})`
            : formulario.descricao.trim(),

        descricaoBase:
          formulario.descricao.trim(),

        valor: Number(
          formulario.valor,
        ),

        valorOriginal: Number(
          formulario.valor,
        ),

        valorPagoAcumulado: 0,

        tipo: formulario.tipo,

        categoriaId:
          formulario.categoriaId,

        categoriaNome:
          categoria?.nome ||
          "Sem categoria",

        cartaoId: cartao?.id || "",
        cartaoNome:
          cartao?.nome || "",

        data: mesRecorrencia.data,

        dataVencimento:
          mesRecorrencia.data,

        mes: mesRecorrencia.mes,

        pago: false,

        pagamentoParcial: false,

        recorrente:
          formulario.recorrente,

        recorrenciaId,

        recorrenciaIndice:
          mesRecorrencia.indice,

        recorrenciaTotal:
          meses.length,

        parcelaAtual:
          mesRecorrencia.indice,

        totalParcelas:
          meses.length,

        observacao:
          formulario.observacao.trim(),

        createdAt: agora,
        updatedAt: agora,
      });
    });

    await batch.commit();
  }

  async function salvarEdicao() {
    if (!lancamento) {
      throw new Error(
        "Lançamento não encontrado.",
      );
    }

    if (
      lancamento.pago ||
      lancamento.pagamentoParcial ||
      Number(
        lancamento.valorPagoAcumulado ||
          0,
      ) > 0
    ) {
      throw new Error(
        "Estorne os pagamentos antes de editar este lançamento.",
      );
    }

    const categoria =
      categorias.find(
        (item) =>
          item.id ===
          formulario.categoriaId,
      );

    const cartao = cartoes.find(
      (item) =>
        item.id === formulario.cartaoId,
    );

    await updateDoc(
      doc(
        db,
        "lancamentos",
        lancamento.id,
      ),
      {
        descricao:
          formulario.descricao.trim(),

        descricaoBase:
          formulario.descricao.trim(),

        valor: Number(
          formulario.valor,
        ),

        valorOriginal: Number(
          formulario.valor,
        ),

        tipo: formulario.tipo,

        categoriaId:
          formulario.categoriaId,

        categoriaNome:
          categoria?.nome ||
          "Sem categoria",

        cartaoId: cartao?.id || "",

        cartaoNome:
          cartao?.nome || "",

        data:
          formulario.dataVencimento,

        dataVencimento:
          formulario.dataVencimento,

        mes: formulario.dataVencimento.slice(
          0,
          7,
        ),

        observacao:
          formulario.observacao.trim(),

        updatedAt:
          new Date().toISOString(),
      },
    );
  }

  async function salvar(
    evento: FormEvent,
  ) {
    evento.preventDefault();

    if (salvando) return;

    try {
      validar();
      setErro("");
      setSalvando(true);

      if (modo === "novo") {
        await salvarNovo();
      } else {
        await salvarEdicao();
      }

      aoSalvar?.();
      fechar();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o lançamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  if (!aberta) return null;

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{
        background:
          "rgba(15,23,42,.68)",
        zIndex: 2500,
      }}
      onMouseDown={(evento) => {
        if (
          evento.target ===
            evento.currentTarget &&
          !salvando
        ) {
          fechar();
        }
      }}
    >
      <div
        className="bg-white shadow-lg rounded-4 w-100"
        style={{
          maxWidth: 820,
          maxHeight: "94vh",
          overflowY: "auto",
        }}
      >
        <div className="p-4 border-bottom d-flex justify-content-between align-items-center">
          <div>
            <h4 className="fw-bold mb-1">
              {modo === "novo"
                ? "Cadastrar lançamento"
                : "Editar lançamento"}
            </h4>

            <p className="text-secondary mb-0">
              Categoria, vencimento e
              recorrência mensal.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-light"
            onClick={fechar}
            disabled={salvando}
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={salvar}>
          <div className="p-4">
            {erro && (
              <div className="alert alert-danger">
                {erro}
              </div>
            )}

            <div className="row g-3">
              <div className="col-12">
                <label className="form-label fw-semibold">
                  Descrição
                </label>

                <input
                  className="form-control"
                  value={
                    formulario.descricao
                  }
                  onChange={(evento) =>
                    atualizar(
                      "descricao",
                      evento.target.value,
                    )
                  }
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Valor
                </label>

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  className="form-control"
                  value={
                    formulario.valor || ""
                  }
                  onChange={(evento) =>
                    atualizar(
                      "valor",
                      Number(
                        evento.target.value,
                      ),
                    )
                  }
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Tipo
                </label>

                <select
                  className="form-select"
                  value={formulario.tipo}
                  onChange={(evento) => {
                    const tipo =
                      evento.target
                        .value as TipoLancamento;

                    atualizar("tipo", tipo);
                    atualizar(
                      "categoriaId",
                      "",
                    );

                    if (
                      tipo !== "cartao"
                    ) {
                      atualizar(
                        "cartaoId",
                        "",
                      );
                    }
                  }}
                >
                  <option value="receita">
                    Receita
                  </option>

                  <option value="despesa">
                    Despesa
                  </option>

                  <option value="cartao">
                    Cartão
                  </option>

                  <option value="poupanca">
                    Poupança
                  </option>
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Categoria
                </label>

                <select
                  className="form-select"
                  value={
                    formulario.categoriaId
                  }
                  onChange={(evento) =>
                    atualizar(
                      "categoriaId",
                      evento.target.value,
                    )
                  }
                  required
                >
                  <option value="">
                    Selecione
                  </option>

                  {categoriasDisponiveis.map(
                    (categoria) => (
                      <option
                        key={categoria.id}
                        value={categoria.id}
                      >
                        {categoria.nome}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Data do vencimento
                </label>

                <input
                  type="date"
                  className="form-control"
                  value={
                    formulario.dataVencimento
                  }
                  onChange={(evento) =>
                    atualizar(
                      "dataVencimento",
                      evento.target.value,
                    )
                  }
                  required
                />
              </div>

              {formulario.tipo ===
                "cartao" && (
                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Cartão
                  </label>

                  <select
                    className="form-select"
                    value={
                      formulario.cartaoId
                    }
                    onChange={(evento) =>
                      atualizar(
                        "cartaoId",
                        evento.target.value,
                      )
                    }
                    required
                  >
                    <option value="">
                      Selecione
                    </option>

                    {cartoes.map(
                      (cartao) => (
                        <option
                          key={cartao.id}
                          value={cartao.id}
                        >
                          {cartao.nome}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              )}

              {modo === "novo" && (
                <>
                  <div className="col-md-6 d-flex align-items-end">
                    <div className="form-check mb-2">
                      <input
                        id="recorrente"
                        type="checkbox"
                        className="form-check-input"
                        checked={
                          formulario.recorrente
                        }
                        onChange={(evento) =>
                          atualizar(
                            "recorrente",
                            evento.target.checked,
                          )
                        }
                      />

                      <label
                        className="form-check-label fw-semibold"
                        htmlFor="recorrente"
                      >
                        Repetir todos os meses
                      </label>
                    </div>
                  </div>

                  {formulario.recorrente && (
                    <div className="col-md-6">
                      <label className="form-label fw-semibold">
                        Quantidade de meses
                      </label>

                      <input
                        type="number"
                        min="2"
                        max="60"
                        className="form-control"
                        value={
                          formulario.quantidadeMeses
                        }
                        onChange={(evento) =>
                          atualizar(
                            "quantidadeMeses",
                            Number(
                              evento.target
                                .value,
                            ),
                          )
                        }
                      />
                    </div>
                  )}

                  {formulario.recorrente && (
                    <div className="col-12">
                      <div className="alert alert-info mb-0">
                        Cada mês será salvo
                        separadamente. Assim,
                        você poderá editar o
                        valor ou excluir somente
                        um mês.
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="col-12">
                <label className="form-label fw-semibold">
                  Observação
                </label>

                <textarea
                  className="form-control"
                  rows={3}
                  value={
                    formulario.observacao
                  }
                  onChange={(evento) =>
                    atualizar(
                      "observacao",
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
              onClick={fechar}
              disabled={salvando}
            >
              Cancelar
            </button>

            <button
              className="btn btn-primary"
              disabled={salvando}
            >
              {salvando && (
                <Loader2
                  size={17}
                  className="me-2 spin-modal"
                />
              )}

              <Save
                size={17}
                className="me-2"
              />

              {modo === "editar"
                ? "Salvar somente este mês"
                : "Salvar lançamento"}
            </button>
          </div>
        </form>
      </div>

      <style jsx global>{`
        .spin-modal {
          animation: spin-modal 0.8s
            linear infinite;
        }

        @keyframes spin-modal {
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}
