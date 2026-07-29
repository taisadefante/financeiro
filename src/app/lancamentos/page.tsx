"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  criarLancamento,
  editarLancamento,
  EscopoEdicaoLancamento,
  estornarLancamento,
  excluirLancamentoSeguro,
  pagarLancamento,
} from "@/lib/financeiro";
import {
  Cartao,
  Categoria,
  ContaCorrente,
  FormaPagamento,
  Lancamento,
  TipoLancamento,
} from "@/lib/types";
import { mesAtual, moeda, hoje } from "@/lib/utils";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  FormEvent,
  ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";

type DadosFormulario = {
  descricao: string;
  valor: number;
  tipo: TipoLancamento;
  categoriaId: string;
  cartaoId: string;
  data: string;
  parcelas: number;
  recorrente: boolean;
  observacao: string;
};

const FORMULARIO_INICIAL: DadosFormulario = {
  descricao: "",
  valor: 0,
  tipo: "despesa",
  categoriaId: "",
  cartaoId: "",
  data: hoje(),
  parcelas: 1,
  recorrente: false,
  observacao: "",
};

function removerIdentificacaoParcela(descricao: string) {
  return descricao.replace(/\s+\(\d+\/\d+\)\s*$/, "").trim();
}

export default function LancamentosPage() {
  const { user } = useAuth();

  const [lista, setLista] = useState<Lancamento[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [contas, setContas] = useState<ContaCorrente[]>([]);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);

  const [mes, setMes] = useState(mesAtual());
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState(false);

  const [modalNovo, setModalNovo] = useState(false);
  const [editando, setEditando] = useState<Lancamento | null>(null);
  const [confirmandoEscopo, setConfirmandoEscopo] = useState(false);
  const [pagando, setPagando] = useState<Lancamento | null>(null);

  const [formulario, setFormulario] =
    useState<DadosFormulario>(FORMULARIO_INICIAL);

  const [contaId, setContaId] = useState("");
  const [formaPagamento, setFormaPagamento] =
    useState<Exclude<FormaPagamento, "cartao">>("conta_corrente");
  const [dataPagamento, setDataPagamento] = useState(hoje());

  useEffect(() => {
    if (!user) return;

    const filtro = where("userId", "==", user.uid);

    const unsubscribeLancamentos = onSnapshot(
      query(collection(db, "lancamentos"), filtro),
      (snapshot) => {
        setLista(
          snapshot.docs.map((documento) => ({
            id: documento.id,
            ...documento.data(),
          })) as Lancamento[],
        );
      },
    );

    const unsubscribeCategorias = onSnapshot(
      query(collection(db, "categorias"), filtro),
      (snapshot) => {
        setCategorias(
          snapshot.docs.map((documento) => ({
            id: documento.id,
            ...documento.data(),
          })) as Categoria[],
        );
      },
    );

    const unsubscribeContas = onSnapshot(
      query(collection(db, "contas"), filtro),
      (snapshot) => {
        setContas(
          snapshot.docs.map((documento) => ({
            id: documento.id,
            ...documento.data(),
          })) as ContaCorrente[],
        );
      },
    );

    const unsubscribeCartoes = onSnapshot(
      query(collection(db, "cartoes"), filtro),
      (snapshot) => {
        setCartoes(
          snapshot.docs.map((documento) => ({
            id: documento.id,
            ...documento.data(),
          })) as Cartao[],
        );
      },
    );

    return () => {
      unsubscribeLancamentos();
      unsubscribeCategorias();
      unsubscribeContas();
      unsubscribeCartoes();
    };
  }, [user]);

  const filtrada = useMemo(() => {
    const termo = busca.toLowerCase().trim();

    return lista
      .filter((item) => item.mes === mes)
      .filter((item) => {
        if (!termo) return true;

        return (
          item.descricao.toLowerCase().includes(termo) ||
          item.categoriaNome.toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [lista, mes, busca]);

  const resumo = useMemo(
    () => ({
      receitas: filtrada
        .filter((item) => item.tipo === "receita")
        .reduce((total, item) => total + Number(item.valor || 0), 0),

      despesas: filtrada
        .filter(
          (item) => item.tipo === "despesa" || item.tipo === "cartao",
        )
        .reduce((total, item) => total + Number(item.valor || 0), 0),

      aberto: filtrada
        .filter((item) => !item.pago && item.tipo !== "receita")
        .reduce((total, item) => total + Number(item.valor || 0), 0),
    }),
    [filtrada],
  );

  const categoriasDisponiveis = useMemo(() => {
    return categorias
      .filter((categoria) => {
        if (formulario.tipo === "receita") {
          return categoria.tipo === "receita" || categoria.tipo === "ambos";
        }

        return categoria.tipo === "despesa" || categoria.tipo === "ambos";
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [categorias, formulario.tipo]);

  const possuiLancamentosProximos = useMemo(() => {
    if (!editando) return false;

    const grupoCompra = editando.compraId || "";
    const grupoRecorrencia = editando.recorrenciaId || "";
    if (!grupoCompra && !grupoRecorrencia) return false;

    const parcelaBase = Number(editando.parcelaAtual || 1);

    return lista.some((item) => {
      const mesmoGrupo = grupoCompra
        ? item.compraId === grupoCompra
        : item.recorrenciaId === grupoRecorrencia;

      return (
        mesmoGrupo &&
        !item.pago &&
        Number(item.parcelaAtual || 1) > parcelaBase
      );
    });
  }, [editando, lista]);

  function atualizarFormulario<K extends keyof DadosFormulario>(
    campo: K,
    valor: DadosFormulario[K],
  ) {
    setFormulario((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));
  }

  function limparFormulario() {
    setFormulario({
      ...FORMULARIO_INICIAL,
      data: hoje(),
    });
  }

  function abrirNovo() {
    setEditando(null);
    limparFormulario();
    setModalNovo(true);
  }

  function abrirEdicao(lancamento: Lancamento) {
    if (lancamento.pago) {
      alert(
        "Este lançamento já está pago. Estorne o pagamento antes de editar.",
      );
      return;
    }

    setEditando(lancamento);
    setFormulario({
      descricao: removerIdentificacaoParcela(lancamento.descricao),
      valor: Number(lancamento.valor || 0),
      tipo: lancamento.tipo,
      categoriaId: lancamento.categoriaId,
      cartaoId: lancamento.cartaoId || "",
      data: lancamento.data,
      parcelas: Number(lancamento.totalParcelas || 1),
      recorrente: Boolean(lancamento.recorrente),
      observacao: lancamento.observacao || "",
    });
  }

  function fecharEdicao() {
    if (salvando) return;
    setEditando(null);
    setConfirmandoEscopo(false);
    limparFormulario();
  }

  function validarFormulario() {
    if (!formulario.descricao.trim()) {
      alert("Informe a descrição.");
      return false;
    }

    if (Number(formulario.valor) <= 0) {
      alert("Informe um valor válido.");
      return false;
    }

    if (!formulario.categoriaId) {
      alert("Selecione a categoria.");
      return false;
    }

    if (formulario.tipo === "cartao" && !formulario.cartaoId) {
      alert("Selecione o cartão.");
      return false;
    }

    return true;
  }

  async function salvarNovo(evento: FormEvent) {
    evento.preventDefault();
    if (!user || salvando || !validarFormulario()) return;

    const categoria = categorias.find(
      (item) => item.id === formulario.categoriaId,
    );
    const cartao = cartoes.find(
      (item) => item.id === formulario.cartaoId,
    );

    try {
      setSalvando(true);

      await criarLancamento({
        userId: user.uid,
        descricao: formulario.descricao,
        valor: Number(formulario.valor),
        tipo: formulario.tipo,
        categoriaId: formulario.categoriaId,
        categoriaNome: categoria?.nome || "Sem categoria",
        data: formulario.data,
        cartao,
        parcelas: Number(formulario.parcelas || 1),
        recorrente: formulario.recorrente,
        observacao: formulario.observacao,
      });

      setModalNovo(false);
      limparFormulario();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o lançamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  function solicitarEdicao(evento: FormEvent) {
    evento.preventDefault();
    if (!editando || !validarFormulario()) return;

    if (possuiLancamentosProximos) {
      setConfirmandoEscopo(true);
      return;
    }

    void confirmarEdicao("atual");
  }

  async function confirmarEdicao(escopo: EscopoEdicaoLancamento) {
    if (!user || !editando || salvando) return;

    const categoria = categorias.find(
      (item) => item.id === formulario.categoriaId,
    );
    const cartao = cartoes.find(
      (item) => item.id === formulario.cartaoId,
    );

    try {
      setSalvando(true);

      const resultado = await editarLancamento({
        userId: user.uid,
        lancamento: editando,
        lancamentos: lista,
        escopo,
        dados: {
          descricao: formulario.descricao,
          valor: Number(formulario.valor),
          tipo: formulario.tipo,
          categoriaId: formulario.categoriaId,
          categoriaNome: categoria?.nome || "Sem categoria",
          data: formulario.data,
          observacao: formulario.observacao,
          cartao,
        },
      });

      setConfirmandoEscopo(false);
      setEditando(null);
      limparFormulario();

      if (resultado.editados > 1) {
        alert(`${resultado.editados} lançamentos foram atualizados.`);
      }
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível editar o lançamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarPagamento(evento: FormEvent) {
    evento.preventDefault();
    if (!user || !pagando || salvando) return;

    const conta = contas.find((item) => item.id === contaId);
    if (!conta) {
      alert("Selecione a conta.");
      return;
    }

    try {
      setSalvando(true);

      await pagarLancamento({
        userId: user.uid,
        lancamento: pagando,
        conta,
        dataPagamento,
        formaPagamento,
      });

      setPagando(null);
      setContaId("");
      setDataPagamento(hoje());
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível pagar o lançamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Lançamentos</h1>
            <p className="text-secondary mb-0">
              Receitas, despesas, cartão e poupança.
            </p>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <input
              type="month"
              className="form-control"
              value={mes}
              onChange={(evento) => setMes(evento.target.value)}
            />

            <button className="btn btn-primary" onClick={abrirNovo}>
              <Plus size={18} className="me-2" />
              Novo lançamento
            </button>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <Resumo
            titulo="Receitas"
            valor={resumo.receitas}
            classe="text-success"
          />
          <Resumo
            titulo="Despesas"
            valor={resumo.despesas}
            classe="text-danger"
          />
          <Resumo
            titulo="Em aberto"
            valor={resumo.aberto}
            classe="text-warning"
          />
        </div>

        <div className="bg-white shadow-sm rounded-4 p-3 mb-3">
          <div className="input-group">
            <span className="input-group-text bg-white">
              <Search size={18} />
            </span>
            <input
              className="form-control"
              placeholder="Buscar descrição ou categoria"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
            />
          </div>
        </div>

        <div className="bg-white shadow-sm rounded-4 overflow-hidden">
          {filtrada.map((item) => (
            <div
              className="p-3 border-bottom d-flex flex-column flex-lg-row align-items-lg-center gap-3"
              key={item.id}
            >
              <div className="flex-grow-1">
                <strong>{item.descricao}</strong>
                <div className="small text-secondary">
                  {item.categoriaNome} • {item.data}
                  {item.cartaoNome ? ` • ${item.cartaoNome}` : ""}
                </div>
              </div>

              <div className="text-lg-end">
                <strong
                  className={
                    item.tipo === "receita"
                      ? "text-success"
                      : "text-danger"
                  }
                >
                  {moeda(Number(item.valor || 0))}
                </strong>

                <div>
                  <span
                    className={`badge ${
                      item.pago
                        ? "bg-success"
                        : "bg-warning text-dark"
                    }`}
                  >
                    {item.pago ? "Pago" : "Aberto"}
                  </span>
                </div>
              </div>

              <div className="d-flex gap-2">
                {!item.pago && item.tipo !== "cartao" && (
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    title="Marcar como pago"
                    onClick={() => setPagando(item)}
                  >
                    <CheckCircle2 size={16} />
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  title={
                    item.pago
                      ? "Estorne antes de editar"
                      : "Editar lançamento"
                  }
                  disabled={item.pago}
                  onClick={() => abrirEdicao(item)}
                >
                  <Edit3 size={16} />
                </button>

                {item.pago && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-warning"
                    title="Estornar pagamento"
                    onClick={async () => {
                      if (!user) return;

                      try {
                        await estornarLancamento(user.uid, item);
                      } catch (error) {
                        alert(
                          error instanceof Error
                            ? error.message
                            : "Não foi possível estornar.",
                        );
                      }
                    }}
                  >
                    <RefreshCw size={16} />
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  title="Excluir lançamento"
                  onClick={async () => {
                    if (
                      !user ||
                      !confirm("Excluir este lançamento?")
                    ) {
                      return;
                    }

                    try {
                      await excluirLancamentoSeguro(user.uid, item);
                    } catch (error) {
                      alert(
                        error instanceof Error
                          ? error.message
                          : "Não foi possível excluir.",
                      );
                    }
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}

          {!filtrada.length && (
            <div className="p-5 text-center text-secondary">
              Nenhum lançamento encontrado.
            </div>
          )}
        </div>
      </div>

      {modalNovo && (
        <Modal
          titulo="Novo lançamento"
          fechar={() => {
            setModalNovo(false);
            limparFormulario();
          }}
        >
          <FormularioLancamento
            formulario={formulario}
            categorias={categoriasDisponiveis}
            cartoes={cartoes}
            salvando={salvando}
            modoEdicao={false}
            atualizar={atualizarFormulario}
            salvar={salvarNovo}
          />
        </Modal>
      )}

      {editando && (
        <Modal titulo="Editar lançamento" fechar={fecharEdicao}>
          <FormularioLancamento
            formulario={formulario}
            categorias={categoriasDisponiveis}
            cartoes={cartoes}
            salvando={salvando}
            modoEdicao
            atualizar={atualizarFormulario}
            salvar={solicitarEdicao}
          />
        </Modal>
      )}

      {confirmandoEscopo && editando && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{
            background: "rgba(15,23,42,.72)",
            zIndex: 3000,
          }}
        >
          <div
            className="bg-white shadow-lg rounded-4 w-100"
            style={{ maxWidth: 520 }}
          >
            <div className="p-4 border-bottom">
              <h4 className="fw-bold mb-2">
                Como deseja aplicar a edição?
              </h4>
              <p className="text-secondary mb-0">
                Este lançamento faz parte de um parcelamento ou de uma
                recorrência.
              </p>
            </div>

            <div className="p-4">
              <button
                type="button"
                className="btn btn-outline-primary w-100 text-start p-3 mb-3"
                disabled={salvando}
                onClick={() => void confirmarEdicao("atual")}
              >
                <strong className="d-block">
                  Editar somente este lançamento
                </strong>
                <small className="text-secondary">
                  Os demais lançamentos continuarão como estão.
                </small>
              </button>

              <button
                type="button"
                className="btn btn-primary w-100 text-start p-3"
                disabled={salvando}
                onClick={() => void confirmarEdicao("proximos")}
              >
                <strong className="d-block">
                  Editar este e todos os próximos
                </strong>
                <small className="text-white-50">
                  A alteração será aplicada às parcelas futuras ainda
                  não pagas.
                </small>
              </button>
            </div>

            <div className="p-4 border-top text-end">
              <button
                type="button"
                className="btn btn-light"
                disabled={salvando}
                onClick={() => setConfirmandoEscopo(false)}
              >
                Voltar
              </button>
            </div>
          </div>
        </div>
      )}

      {pagando && (
        <Modal
          titulo={`Pagar: ${pagando.descricao}`}
          fechar={() => setPagando(null)}
        >
          <form onSubmit={confirmarPagamento}>
            <div className="mb-3">
              <label className="form-label fw-semibold">Conta</label>
              <select
                className="form-select"
                value={contaId}
                onChange={(evento) => setContaId(evento.target.value)}
                required
              >
                <option value="">Selecione</option>
                {contas.map((conta) => (
                  <option key={conta.id} value={conta.id}>
                    {conta.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">
                Forma de pagamento
              </label>
              <select
                className="form-select"
                value={formaPagamento}
                onChange={(evento) =>
                  setFormaPagamento(
                    evento.target.value as Exclude<
                      FormaPagamento,
                      "cartao"
                    >,
                  )
                }
              >
                <option value="conta_corrente">Conta corrente</option>
                <option value="pix">PIX</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="boleto">Boleto</option>
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">
                Data do pagamento
              </label>
              <input
                type="date"
                className="form-control"
                value={dataPagamento}
                onChange={(evento) =>
                  setDataPagamento(evento.target.value)
                }
                required
              />
            </div>

            <button
              className="btn btn-success w-100"
              disabled={salvando}
            >
              {salvando ? "Salvando..." : "Confirmar pagamento"}
            </button>
          </form>
        </Modal>
      )}
    </LayoutApp>
  );
}

type FormularioLancamentoProps = {
  formulario: DadosFormulario;
  categorias: Categoria[];
  cartoes: Cartao[];
  salvando: boolean;
  modoEdicao: boolean;
  atualizar: <K extends keyof DadosFormulario>(
    campo: K,
    valor: DadosFormulario[K],
  ) => void;
  salvar: (evento: FormEvent) => void;
};

function FormularioLancamento({
  formulario,
  categorias,
  cartoes,
  salvando,
  modoEdicao,
  atualizar,
  salvar,
}: FormularioLancamentoProps) {
  return (
    <form onSubmit={salvar}>
      <div className="row g-3">
        <div className="col-12">
          <label className="form-label fw-semibold">Descrição</label>
          <input
            className="form-control"
            value={formulario.descricao}
            onChange={(evento) =>
              atualizar("descricao", evento.target.value)
            }
            required
          />
        </div>

        <div className="col-md-6">
          <label className="form-label fw-semibold">
            {modoEdicao
              ? "Valor deste lançamento/parcela"
              : "Valor"}
          </label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            className="form-control"
            value={formulario.valor || ""}
            onChange={(evento) =>
              atualizar("valor", Number(evento.target.value))
            }
            required
          />
        </div>

        <div className="col-md-6">
          <label className="form-label fw-semibold">Tipo</label>
          <select
            className="form-select"
            value={formulario.tipo}
            onChange={(evento) => {
              const novoTipo = evento.target.value as TipoLancamento;
              atualizar("tipo", novoTipo);

              if (novoTipo !== "cartao") {
                atualizar("cartaoId", "");
              }
            }}
          >
            <option value="receita">Receita</option>
            <option value="despesa">Despesa</option>
            <option value="cartao">Cartão</option>
            <option value="poupanca">Poupança</option>
          </select>
        </div>

        <div className="col-md-6">
          <label className="form-label fw-semibold">Categoria</label>
          <select
            className="form-select"
            value={formulario.categoriaId}
            onChange={(evento) =>
              atualizar("categoriaId", evento.target.value)
            }
            required
          >
            <option value="">Selecione</option>
            {categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
        </div>

        <div className="col-md-6">
          <label className="form-label fw-semibold">Data</label>
          <input
            type="date"
            className="form-control"
            value={formulario.data}
            onChange={(evento) => atualizar("data", evento.target.value)}
            required
          />
        </div>

        {formulario.tipo === "cartao" && (
          <div className="col-md-6">
            <label className="form-label fw-semibold">Cartão</label>
            <select
              className="form-select"
              value={formulario.cartaoId}
              onChange={(evento) =>
                atualizar("cartaoId", evento.target.value)
              }
              required
            >
              <option value="">Selecione</option>
              {cartoes.map((cartao) => (
                <option key={cartao.id} value={cartao.id}>
                  {cartao.nome}
                </option>
              ))}
            </select>
          </div>
        )}

        {!modoEdicao && (
          <>
            <div className="col-md-6">
              <label className="form-label fw-semibold">Parcelas</label>
              <input
                type="number"
                min="1"
                max="60"
                className="form-control"
                value={formulario.parcelas}
                onChange={(evento) =>
                  atualizar("parcelas", Number(evento.target.value))
                }
                disabled={formulario.recorrente}
              />
            </div>

            <div className="col-12">
              <div className="form-check">
                <input
                  className="form-check-input"
                  type="checkbox"
                  checked={formulario.recorrente}
                  onChange={(evento) =>
                    atualizar("recorrente", evento.target.checked)
                  }
                  id="recorrente"
                />
                <label
                  className="form-check-label"
                  htmlFor="recorrente"
                >
                  Repetir por 6 meses
                </label>
              </div>
            </div>
          </>
        )}

        <div className="col-12">
          <label className="form-label fw-semibold">Observação</label>
          <textarea
            className="form-control"
            rows={3}
            value={formulario.observacao}
            onChange={(evento) =>
              atualizar("observacao", evento.target.value)
            }
          />
        </div>
      </div>

      <button
        className="btn btn-primary w-100 mt-4"
        disabled={salvando}
      >
        {salvando
          ? "Salvando..."
          : modoEdicao
            ? "Salvar alterações"
            : "Salvar lançamento"}
      </button>
    </form>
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
        <small className="text-secondary">{titulo}</small>
        <h4 className={`fw-bold mb-0 ${classe}`}>{moeda(valor)}</h4>
      </div>
    </div>
  );
}

function Modal({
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
        background: "rgba(15,23,42,.65)",
        zIndex: 2000,
      }}
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) fechar();
      }}
    >
      <div
        className="bg-white shadow-lg rounded-4 w-100"
        style={{
          maxWidth: 680,
          maxHeight: "92vh",
          overflowY: "auto",
        }}
      >
        <div className="p-4 border-bottom d-flex justify-content-between align-items-center">
          <h4 className="fw-bold mb-0">{titulo}</h4>
          <button
            type="button"
            className="btn btn-light"
            onClick={fechar}
          >
            <X size={19} />
          </button>
        </div>

        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
