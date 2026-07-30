"use client";

import LayoutApp from "@/components/LayoutApp";
import CategoriaLancamentosRetratil from "@/components/lancamentos/CategoriaLancamentosRetratil";
import ModalLancamento, {
  LancamentoDetalhado,
} from "@/components/lancamentos/ModalLancamento";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  estornarLancamento,
  excluirLancamentoSeguro,
  pagarLancamento,
} from "@/lib/financeiro";
import {
  ContaCorrente,
  FormaPagamento,
  Lancamento,
} from "@/lib/types";
import {
  hoje,
  mesAtual,
  moeda,
} from "@/lib/utils";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  CheckCircle2,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  FormEvent,
  ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";

type CategoriaAgrupada = {
  categoriaId: string;
  categoriaNome: string;
  lancamentos: LancamentoDetalhado[];
};

function normalizar(
  valor?: string | null,
) {
  return String(valor || "")
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase()
    .trim();
}

function removerCamposUndefined<T>(
  valor: T,
): T {
  if (Array.isArray(valor)) {
    return valor
      .filter(
        (item) => item !== undefined,
      )
      .map((item) =>
        removerCamposUndefined(item),
      ) as T;
  }

  if (
    valor !== null &&
    typeof valor === "object" &&
    !(valor instanceof Date)
  ) {
    const resultado: Record<
      string,
      unknown
    > = {};

    Object.entries(
      valor as Record<string, unknown>,
    ).forEach(([chave, item]) => {
      if (item === undefined) return;

      resultado[chave] =
        removerCamposUndefined(item);
    });

    return resultado as T;
  }

  return valor;
}

export default function LancamentosPage() {
  const { user } = useAuth();

  const [lista, setLista] =
    useState<LancamentoDetalhado[]>(
      [],
    );

  const [contas, setContas] =
    useState<ContaCorrente[]>([]);

  const [mes, setMes] =
    useState(mesAtual());

  const [busca, setBusca] =
    useState("");

  const [
    modalNovo,
    setModalNovo,
  ] = useState(false);

  const [
    editando,
    setEditando,
  ] =
    useState<LancamentoDetalhado | null>(
      null,
    );

  const [pagando, setPagando] =
    useState<LancamentoDetalhado | null>(
      null,
    );

  const [contaId, setContaId] =
    useState("");

  const [
    dataPagamento,
    setDataPagamento,
  ] = useState(hoje());

  const [
    valorPagamento,
    setValorPagamento,
  ] = useState(0);

  const [
    formaPagamento,
    setFormaPagamento,
  ] = useState<
    Exclude<FormaPagamento, "cartao">
  >("conta_corrente");

  const [salvando, setSalvando] =
    useState(false);

  useEffect(() => {
    if (!user) return;

    const filtro = where(
      "userId",
      "==",
      user.uid,
    );

    const unsubscribeLancamentos =
      onSnapshot(
        query(
          collection(db, "lancamentos"),
          filtro,
        ),
        (snapshot) => {
          setLista(
            snapshot.docs.map(
              (documento) => ({
                id: documento.id,
                ...documento.data(),
              }),
            ) as LancamentoDetalhado[],
          );
        },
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

    return () => {
      unsubscribeLancamentos();
      unsubscribeContas();
    };
  }, [user]);

  const categoriasAgrupadas =
    useMemo<CategoriaAgrupada[]>(
      () => {
        const termo =
          normalizar(busca);

        const filtrados = lista
          .filter(
            (item) =>
              item.mes === mes,
          )
          .filter((item) => {
            if (!termo) return true;

            return [
              item.descricao,
              item.descricaoBase,
              item.categoriaNome,
              item.observacao,
              item.contaNome,
              item.ultimaContaPagamentoNome,
            ].some((valor) =>
              normalizar(
                String(valor || ""),
              ).includes(termo),
            );
          });

        const mapaCategorias =
          new Map<
            string,
            CategoriaAgrupada
          >();

        filtrados.forEach((item) => {
          const categoriaId =
            item.categoriaId ||
            "sem-categoria";

          const categoriaNome =
            item.categoriaNome ||
            "Sem categoria";

          if (
            !mapaCategorias.has(
              categoriaId,
            )
          ) {
            mapaCategorias.set(
              categoriaId,
              {
                categoriaId,
                categoriaNome,
                lancamentos: [],
              },
            );
          }

          mapaCategorias
            .get(categoriaId)
            ?.lancamentos.push(item);
        });

        return [
          ...mapaCategorias.values(),
        ]
          .map((categoria) => ({
            ...categoria,

            lancamentos: [
              ...categoria.lancamentos,
            ].sort((a, b) => {
              const dataA =
                a.dataVencimento ||
                a.data ||
                "";

              const dataB =
                b.dataVencimento ||
                b.data ||
                "";

              return dataA.localeCompare(
                dataB,
              );
            }),
          }))
          .sort((a, b) =>
            a.categoriaNome.localeCompare(
              b.categoriaNome,
              "pt-BR",
            ),
          );
      },
      [lista, mes, busca],
    );

  const resumo = useMemo(() => {
    const principais = lista.filter(
      (item) =>
        item.mes === mes &&
        !item.partePaga,
    );

    return {
      total: principais.reduce(
        (total, item) =>
          total +
          Number(
            item.valorOriginal ||
              item.valor ||
              0,
          ),
        0,
      ),

      pago: principais.reduce(
        (total, item) =>
          total +
          (item.pago
            ? Number(
                item.valorOriginal ||
                  item.valor ||
                  0,
              )
            : Number(
                item.valorPagoAcumulado ||
                  0,
              )),
        0,
      ),

      aberto: principais.reduce(
        (total, item) =>
          total +
          (item.pago
            ? 0
            : Number(
                item.valor || 0,
              )),
        0,
      ),
    };
  }, [lista, mes]);

  function abrirPagamento(
    item: LancamentoDetalhado,
  ) {
    setPagando(item);
    setContaId("");
    setDataPagamento(hoje());

    setValorPagamento(
      Number(item.valor || 0),
    );

    setFormaPagamento(
      "conta_corrente",
    );
  }

  async function registrarPagamento(
    lancamento: LancamentoDetalhado,
    valor: number,
    conta: ContaCorrente,
  ) {
    if (!user) {
      throw new Error(
        "Usuário não autenticado.",
      );
    }

    const saldo = Number(
      lancamento.valor || 0,
    );

    const pagoAnterior = Number(
      lancamento.valorPagoAcumulado ||
        0,
    );

    const original = Number(
      lancamento.valorOriginal ||
        saldo + pagoAnterior,
    );

    if (
      !Number.isFinite(valor) ||
      valor <= 0 ||
      valor > saldo
    ) {
      throw new Error(
        "Informe um valor de pagamento válido.",
      );
    }

    const agora =
      new Date().toISOString();

    if (valor === saldo) {
      await updateDoc(
        doc(
          db,
          "lancamentos",
          lancamento.id,
        ),
        {
          valorOriginal: original,
          valorPagoAcumulado:
            pagoAnterior + valor,
          updatedAt: agora,
        },
      );

      try {
        await pagarLancamento({
          userId: user.uid,

          lancamento: {
            ...lancamento,
            valorOriginal: original,
            valorPagoAcumulado:
              pagoAnterior + valor,
          } as Lancamento,

          conta,
          dataPagamento,
          formaPagamento,
        });
      } catch (erro) {
        await updateDoc(
          doc(
            db,
            "lancamentos",
            lancamento.id,
          ),
          {
            valorOriginal:
              lancamento.valorOriginal ??
              deleteField(),

            valorPagoAcumulado:
              pagoAnterior,

            updatedAt:
              new Date().toISOString(),
          },
        );

        throw erro;
      }

      return;
    }

    const novoSaldo = saldo - valor;
    const novoPagoAcumulado =
      pagoAnterior + valor;

    /*
     * Nunca envie o campo id para addDoc.
     * O ID é criado pelo próprio Firestore.
     */
    const {
      id: _idIgnorado,
      ...dadosOriginais
    } = lancamento;

    const dadosParciais =
      removerCamposUndefined({
        ...dadosOriginais,

        userId: user.uid,

        descricao: `${lancamento.descricao} — pagamento parcial`,

        valor,

        valorOriginal: valor,

        valorPagoAcumulado: valor,

        pago: false,

        partePaga: true,

        pagamentoParcial: true,

        lancamentoOrigemId:
          lancamento.id,

        dataPagamento: null,

        contaNome: "",

        formaPagamento: "",

        createdAt: agora,

        updatedAt: agora,
      });

    let referenciaParcialId:
      | string
      | null = null;

    try {
      /*
       * A criação fica dentro do try.
       * Assim, qualquer erro também desfaz
       * a alteração feita no lançamento original.
       */
      const referenciaParcial =
        await addDoc(
          collection(
            db,
            "lancamentos",
          ),
          dadosParciais,
        );

      referenciaParcialId =
        referenciaParcial.id;

      await updateDoc(
        doc(
          db,
          "lancamentos",
          lancamento.id,
        ),
        {
          valor: novoSaldo,

          valorOriginal: original,

          valorPagoAcumulado:
            novoPagoAcumulado,

          pagamentoParcial: true,

          ultimoPagamentoEm:
            dataPagamento,

          ultimaContaPagamentoId:
            conta.id,

          ultimaContaPagamentoNome:
            conta.nome,

          ultimaFormaPagamento:
            formaPagamento,

          updatedAt: agora,
        },
      );

      const lancamentoParcial = {
        ...dadosParciais,
        id: referenciaParcial.id,
      } as unknown as Lancamento;

      await pagarLancamento({
        userId: user.uid,

        lancamento:
          lancamentoParcial,

        conta,

        dataPagamento,

        formaPagamento,
      });
    } catch (erro) {
      if (referenciaParcialId) {
        try {
          await deleteDoc(
            doc(
              db,
              "lancamentos",
              referenciaParcialId,
            ),
          );
        } catch (erroExclusao) {
          console.error(
            "Não foi possível remover o registro parcial após o erro:",
            erroExclusao,
          );
        }
      }

      /*
       * Restaura exatamente o estado anterior
       * do lançamento principal.
       */
      try {
        await updateDoc(
          doc(
            db,
            "lancamentos",
            lancamento.id,
          ),
          {
            valor: saldo,

            valorOriginal:
              lancamento.valorOriginal ??
              deleteField(),

            valorPagoAcumulado:
              pagoAnterior,

            pagamentoParcial:
              Boolean(
                lancamento.pagamentoParcial ||
                  pagoAnterior > 0,
              ),

            ultimoPagamentoEm:
              lancamento.ultimoPagamentoEm ??
              deleteField(),

            ultimaContaPagamentoId:
              (
                lancamento as LancamentoDetalhado & {
                  ultimaContaPagamentoId?: string;
                }
              ).ultimaContaPagamentoId ??
              deleteField(),

            ultimaContaPagamentoNome:
              lancamento.ultimaContaPagamentoNome ??
              deleteField(),

            ultimaFormaPagamento:
              lancamento.ultimaFormaPagamento ??
              deleteField(),

            updatedAt:
              new Date().toISOString(),
          },
        );
      } catch (erroRollback) {
        console.error(
          "Não foi possível restaurar o lançamento original:",
          erroRollback,
        );
      }

      throw erro;
    }
  }

  async function confirmarPagamento(
    evento: FormEvent,
  ) {
    evento.preventDefault();

    if (
      !pagando ||
      salvando
    ) {
      return;
    }

    const conta = contas.find(
      (item) => item.id === contaId,
    );

    if (!conta) {
      alert("Selecione uma conta.");
      return;
    }

    try {
      setSalvando(true);

      await registrarPagamento(
        pagando,
        valorPagamento,
        conta,
      );

      setPagando(null);
    } catch (erro) {
      alert(
        erro instanceof Error
          ? erro.message
          : "Não foi possível registrar o pagamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function excluirLancamento(
    item: LancamentoDetalhado,
  ) {
    if (!user) return;

    const mensagem =
      item.recorrenciaId
        ? "Excluir somente este mês? Os outros meses da recorrência continuarão cadastrados."
        : "Excluir este lançamento?";

    if (!confirm(mensagem)) return;

    try {
      await excluirLancamentoSeguro(
        user.uid,
        item,
      );
    } catch (erro) {
      alert(
        erro instanceof Error
          ? erro.message
          : "Não foi possível excluir o lançamento.",
      );
    }
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">
              Lançamentos por categoria
            </h1>

            <p className="text-secondary mb-0">
              Abra uma categoria para
              visualizar diretamente todos
              os lançamentos dela.
            </p>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <input
              type="month"
              className="form-control"
              value={mes}
              onChange={(evento) =>
                setMes(
                  evento.target.value,
                )
              }
            />

            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                setModalNovo(true)
              }
            >
              <Plus
                size={18}
                className="me-2"
              />

              Novo lançamento
            </button>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <Resumo
            titulo="Valor total"
            valor={resumo.total}
            classe="text-primary"
          />

          <Resumo
            titulo="Total pago"
            valor={resumo.pago}
            classe="text-success"
          />

          <Resumo
            titulo="Saldo em aberto"
            valor={resumo.aberto}
            classe="text-danger"
          />
        </div>

        <div className="bg-white shadow-sm rounded-4 p-3 mb-4">
          <div className="input-group">
            <span className="input-group-text bg-white">
              <Search size={18} />
            </span>

            <input
              className="form-control"
              placeholder="Buscar categoria ou lançamento"
              value={busca}
              onChange={(evento) =>
                setBusca(
                  evento.target.value,
                )
              }
            />
          </div>
        </div>

        <div className="d-grid gap-4">
          {categoriasAgrupadas.map(
            (categoria) => (
              <CategoriaLancamentosRetratil
                key={
                  categoria.categoriaId
                }
                categoriaId={
                  categoria.categoriaId
                }
                categoriaNome={
                  categoria.categoriaNome
                }
                lancamentos={
                  categoria.lancamentos
                }
                pagar={
                  abrirPagamento
                }
                editar={setEditando}
                estornar={async (
                  item,
                ) => {
                  if (!user) return;

                  try {
                    await estornarLancamento(
                      user.uid,
                      item,
                    );
                  } catch (erro) {
                    alert(
                      erro instanceof Error
                        ? erro.message
                        : "Não foi possível estornar.",
                    );
                  }
                }}
                excluir={
                  excluirLancamento
                }
              />
            ),
          )}

          {!categoriasAgrupadas.length && (
            <div className="bg-white rounded-4 shadow-sm p-5 text-center text-secondary">
              Nenhum lançamento
              encontrado.
            </div>
          )}
        </div>
      </div>

      <ModalLancamento
        aberta={modalNovo}
        modo="novo"
        fechar={() =>
          setModalNovo(false)
        }
      />

      <ModalLancamento
        aberta={Boolean(editando)}
        modo="editar"
        lancamento={editando}
        fechar={() =>
          setEditando(null)
        }
      />

      {pagando && (
        <ModalSimples
          titulo={`Pagamento: ${pagando.descricao}`}
          fechar={() =>
            setPagando(null)
          }
        >
          <form
            onSubmit={
              confirmarPagamento
            }
          >
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Vencimento
                </label>

                <input
                  className="form-control"
                  value={
                    pagando.dataVencimento ||
                    pagando.data
                  }
                  disabled
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Data do pagamento
                </label>

                <input
                  type="date"
                  className="form-control"
                  value={dataPagamento}
                  onChange={(evento) =>
                    setDataPagamento(
                      evento.target.value,
                    )
                  }
                  required
                />
              </div>

              <div className="col-12">
                <label className="form-label fw-semibold">
                  Valor pago
                </label>

                <input
                  type="number"
                  min="0.01"
                  max={Number(
                    pagando.valor || 0,
                  )}
                  step="0.01"
                  className="form-control"
                  value={
                    valorPagamento || ""
                  }
                  onChange={(evento) =>
                    setValorPagamento(
                      Number(
                        evento.target.value,
                      ),
                    )
                  }
                  required
                />

                <small className="text-secondary">
                  Saldo atual:{" "}
                  {moeda(
                    Number(
                      pagando.valor || 0,
                    ),
                  )}
                </small>
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Conta
                </label>

                <select
                  className="form-select"
                  value={contaId}
                  onChange={(evento) =>
                    setContaId(
                      evento.target.value,
                    )
                  }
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
                        {conta.nome}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Forma de pagamento
                </label>

                <select
                  className="form-select"
                  value={formaPagamento}
                  onChange={(evento) =>
                    setFormaPagamento(
                      evento.target
                        .value as Exclude<
                        FormaPagamento,
                        "cartao"
                      >,
                    )
                  }
                >
                  <option value="conta_corrente">
                    Conta corrente
                  </option>

                  <option value="pix">
                    PIX
                  </option>

                  <option value="dinheiro">
                    Dinheiro
                  </option>

                  <option value="boleto">
                    Boleto
                  </option>
                </select>
              </div>
            </div>

            <button
              className="btn btn-success w-100 mt-4"
              disabled={salvando}
            >
              <CheckCircle2
                size={17}
                className="me-2"
              />

              {valorPagamento <
              Number(
                pagando.valor || 0,
              )
                ? "Registrar pagamento parcial"
                : "Confirmar pagamento"}
            </button>
          </form>
        </ModalSimples>
      )}
    </LayoutApp>
  );
}

function Resumo({
  titulo,
  valor,
  classe,
}: {
  titulo: string;
  valor: number;
  classe: string;
}) {
  return (
    <div className="col-12 col-md-4">
      <div className="bg-white shadow-sm rounded-4 p-4">
        <small className="text-secondary">
          {titulo}
        </small>

        <h4
          className={`fw-bold mb-0 ${classe}`}
        >
          {moeda(valor)}
        </h4>
      </div>
    </div>
  );
}

function ModalSimples({
  titulo,
  fechar,
  children,
}: {
  titulo: string;
  fechar: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{
        background:
          "rgba(15,23,42,.68)",
        zIndex: 2600,
      }}
      onMouseDown={(evento) =>
        evento.target ===
          evento.currentTarget &&
        fechar()
      }
    >
      <div
        className="bg-white rounded-4 shadow-lg w-100"
        style={{
          maxWidth: 650,
        }}
      >
        <div className="p-4 border-bottom d-flex justify-content-between">
          <h4 className="fw-bold mb-0">
            {titulo}
          </h4>

          <button
            type="button"
            className="btn btn-light"
            onClick={fechar}
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4">
          {children}
        </div>
      </div>
    </div>
  );
}