"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Categoria } from "@/lib/types";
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
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

const categoriasIniciais = [
  "Alimentação",
  "Lazer",
  "Carro",
  "Casa",
  "Mercado",
  "Saúde",
  "Educação",
  "Roupas",
  "Viagem",
  "Assinaturas",
  "Salário",
  "Reserva",
];

type TipoCategoria = "receita" | "despesa" | "ambos";

interface CategoriaFirestore extends Categoria {
  id: string;
  createdAt?: string;
  updatedAt?: string;
}

interface Mensagem {
  tipo: "sucesso" | "erro";
  texto: string;
}

export default function Categorias() {
  const { user } = useAuth();

  const [lista, setLista] = useState<CategoriaFirestore[]>([]);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoCategoria>("despesa");

  const [categoriaEditando, setCategoriaEditando] =
    useState<CategoriaFirestore | null>(null);

  const [modalAberta, setModalAberta] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);

  useEffect(() => {
    if (!user) {
      setLista([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);

    const consulta = query(
      collection(db, "categorias"),
      where("userId", "==", user.uid),
    );

    return onSnapshot(
      consulta,
      (snapshot) => {
        const categorias = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        })) as CategoriaFirestore[];

        categorias.sort((categoriaA, categoriaB) =>
          String(categoriaA.nome || "").localeCompare(
            String(categoriaB.nome || ""),
            "pt-BR",
          ),
        );

        setLista(categorias);
        setCarregando(false);
      },
      (error) => {
        console.error("Erro ao carregar categorias:", error);

        setMensagem({
          tipo: "erro",
          texto: "Não foi possível carregar as categorias.",
        });

        setCarregando(false);
      },
    );
  }, [user]);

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

  function limparFormulario() {
    setNome("");
    setTipo("despesa");
    setCategoriaEditando(null);
  }

  function abrirNovaCategoria() {
    limparFormulario();
    setModalAberta(true);
  }

  function abrirEdicao(categoria: CategoriaFirestore) {
    setCategoriaEditando(categoria);
    setNome(categoria.nome || "");
    setTipo((categoria.tipo as TipoCategoria) || "despesa");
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

    if (!nome.trim()) {
      setMensagem({
        tipo: "erro",
        texto: "Informe o nome da categoria.",
      });
      return;
    }

    const nomeNormalizado = nome.trim().toLocaleLowerCase("pt-BR");

    const categoriaDuplicada = lista.some(
      (categoria) =>
        categoria.id !== categoriaEditando?.id &&
        String(categoria.nome || "")
          .trim()
          .toLocaleLowerCase("pt-BR") === nomeNormalizado,
    );

    if (categoriaDuplicada) {
      setMensagem({
        tipo: "erro",
        texto: "Já existe uma categoria com esse nome.",
      });
      return;
    }

    try {
      setSalvando(true);

      const agora = new Date().toISOString();

      if (categoriaEditando) {
        await updateDoc(doc(db, "categorias", categoriaEditando.id), {
          nome: nome.trim(),
          tipo,
          updatedAt: agora,
        });

        setMensagem({
          tipo: "sucesso",
          texto: "Categoria atualizada com sucesso.",
        });
      } else {
        await addDoc(collection(db, "categorias"), {
          nome: nome.trim(),
          tipo,
          userId: user.uid,
          createdAt: agora,
          updatedAt: agora,
        });

        setMensagem({
          tipo: "sucesso",
          texto: "Categoria cadastrada com sucesso.",
        });
      }

      setModalAberta(false);
      limparFormulario();
    } catch (error) {
      console.error("Erro ao salvar categoria:", error);

      setMensagem({
        tipo: "erro",
        texto: categoriaEditando
          ? "Não foi possível atualizar a categoria."
          : "Não foi possível cadastrar a categoria.",
      });
    } finally {
      setSalvando(false);
    }
  }

  async function salvarCategoriaRapida(nomeCategoria: string) {
    if (!user) {
      return;
    }

    const jaExiste = lista.some(
      (categoria) =>
        String(categoria.nome || "")
          .trim()
          .toLocaleLowerCase("pt-BR") ===
        nomeCategoria.trim().toLocaleLowerCase("pt-BR"),
    );

    if (jaExiste) {
      setMensagem({
        tipo: "erro",
        texto: `A categoria "${nomeCategoria}" já está cadastrada.`,
      });
      return;
    }

    try {
      setSalvando(true);

      const agora = new Date().toISOString();

      await addDoc(collection(db, "categorias"), {
        nome: nomeCategoria.trim(),
        tipo,
        userId: user.uid,
        createdAt: agora,
        updatedAt: agora,
      });

      setMensagem({
        tipo: "sucesso",
        texto: `Categoria "${nomeCategoria}" cadastrada com sucesso.`,
      });
    } catch (error) {
      console.error("Erro ao cadastrar categoria rápida:", error);

      setMensagem({
        tipo: "erro",
        texto: `Não foi possível cadastrar a categoria "${nomeCategoria}".`,
      });
    } finally {
      setSalvando(false);
    }
  }

  async function excluirCategoria(categoria: CategoriaFirestore) {
    const confirmado = window.confirm(
      `Deseja excluir a categoria "${categoria.nome}"?`,
    );

    if (!confirmado) {
      return;
    }

    try {
      setExcluindoId(categoria.id);

      await deleteDoc(doc(db, "categorias", categoria.id));

      setMensagem({
        tipo: "sucesso",
        texto: "Categoria excluída com sucesso.",
      });
    } catch (error) {
      console.error("Erro ao excluir categoria:", error);

      setMensagem({
        tipo: "erro",
        texto: "Não foi possível excluir a categoria.",
      });
    } finally {
      setExcluindoId(null);
    }
  }

  function rotuloTipo(tipoCategoria?: string) {
    if (tipoCategoria === "receita") {
      return "Receita";
    }

    if (tipoCategoria === "ambos") {
      return "Receita e despesa";
    }

    return "Despesa";
  }

  function classeTipo(tipoCategoria?: string) {
    if (tipoCategoria === "receita") {
      return "bg-success-subtle text-success";
    }

    if (tipoCategoria === "ambos") {
      return "bg-primary-subtle text-primary";
    }

    return "bg-danger-subtle text-danger";
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Categorias</h1>

            <p className="text-secondary mb-0">
              Crie categorias para despesas, cartões e receitas.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center justify-content-center gap-2"
            onClick={abrirNovaCategoria}
            style={{
              minHeight: 44,
              borderRadius: 12,
              paddingInline: 18,
            }}
          >
            <Plus size={18} />
            Nova categoria
          </button>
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

        <div
          className="card border-0 shadow-sm mb-4"
          style={{ borderRadius: 20 }}
        >
          <div className="card-body p-4">
            <div className="mb-3">
              <h5 className="fw-bold mb-1">Categorias rápidas</h5>

              <small className="text-secondary">
                Escolha o tipo acima ao abrir a modal ou use o tipo atualmente
                selecionado para cadastrar uma categoria sugerida.
              </small>
            </div>

            <div className="d-flex flex-wrap gap-2">
              {categoriasIniciais.map((categoria) => {
                const cadastrada = lista.some(
                  (item) =>
                    String(item.nome || "")
                      .trim()
                      .toLocaleLowerCase("pt-BR") ===
                    categoria.toLocaleLowerCase("pt-BR"),
                );

                return (
                  <button
                    key={categoria}
                    type="button"
                    className={`btn btn-sm ${
                      cadastrada
                        ? "btn-light border text-secondary"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => salvarCategoriaRapida(categoria)}
                    disabled={salvando || cadastrada}
                    title={
                      cadastrada
                        ? "Categoria já cadastrada"
                        : `Cadastrar ${categoria}`
                    }
                    style={{ borderRadius: 10 }}
                  >
                    {cadastrada ? "✓" : "+"} {categoria}
                  </button>
                );
              })}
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
                Carregando categorias...
              </p>
            </div>
          </div>
        ) : lista.length === 0 ? (
          <div
            className="card border-0 shadow-sm"
            style={{ borderRadius: 20 }}
          >
            <div className="card-body text-center py-5">
              <Tags size={46} className="text-secondary mb-3" />

              <h5 className="fw-bold">Nenhuma categoria cadastrada</h5>

              <p className="text-secondary mb-3">
                Cadastre sua primeira categoria para organizar seus
                lançamentos.
              </p>

              <button
                type="button"
                className="btn btn-primary d-inline-flex align-items-center gap-2"
                onClick={abrirNovaCategoria}
                style={{ borderRadius: 12 }}
              >
                <Plus size={18} />
                Nova categoria
              </button>
            </div>
          </div>
        ) : (
          <div className="row g-3">
            {lista.map((categoria) => (
              <div className="col-12 col-md-6 col-xl-4" key={categoria.id}>
                <div
                  className="card border-0 shadow-sm h-100"
                  style={{ borderRadius: 18 }}
                >
                  <div className="card-body d-flex justify-content-between align-items-center gap-3">
                    <div className="d-flex align-items-center gap-3 min-w-0">
                      <div
                        className="d-flex align-items-center justify-content-center flex-shrink-0"
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 13,
                          backgroundColor: "rgba(13, 110, 253, 0.1)",
                          color: "#0d6efd",
                        }}
                      >
                        <Tags size={21} />
                      </div>

                      <div className="min-w-0">
                        <div
                          className="fw-bold text-truncate"
                          title={categoria.nome}
                        >
                          {categoria.nome}
                        </div>

                        <span
                          className={`badge mt-1 ${classeTipo(
                            categoria.tipo,
                          )}`}
                          style={{
                            borderRadius: 999,
                            padding: "6px 10px",
                            fontSize: 12,
                          }}
                        >
                          {rotuloTipo(categoria.tipo)}
                        </span>
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary d-flex align-items-center justify-content-center"
                        title="Editar categoria"
                        aria-label={`Editar categoria ${categoria.nome}`}
                        onClick={() => abrirEdicao(categoria)}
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
                        title="Excluir categoria"
                        aria-label={`Excluir categoria ${categoria.nome}`}
                        onClick={() => excluirCategoria(categoria)}
                        disabled={excluindoId === categoria.id}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                        }}
                      >
                        {excluindoId === categoria.id ? (
                          <Loader2 size={17} className="spin-icon" />
                        ) : (
                          <Trash2 size={17} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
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
            aria-labelledby="titulo-modal-categoria"
          >
            <div className="d-flex justify-content-between align-items-start gap-3 p-4 border-bottom">
              <div>
                <h5
                  id="titulo-modal-categoria"
                  className="fw-bold mb-1"
                >
                  {categoriaEditando
                    ? "Editar categoria"
                    : "Nova categoria"}
                </h5>

                <small className="text-secondary">
                  Informe o nome e defina onde a categoria poderá ser usada.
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
                    htmlFor="nome-categoria"
                    className="form-label fw-semibold"
                  >
                    Nome da categoria
                  </label>

                  <input
                    id="nome-categoria"
                    className="form-control"
                    placeholder="Ex.: Alimentação"
                    value={nome}
                    onChange={(evento) => setNome(evento.target.value)}
                    disabled={salvando}
                    autoFocus
                    style={{
                      minHeight: 44,
                      borderRadius: 12,
                    }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="tipo-categoria"
                    className="form-label fw-semibold"
                  >
                    Tipo da categoria
                  </label>

                  <select
                    id="tipo-categoria"
                    className="form-select"
                    value={tipo}
                    onChange={(evento) =>
                      setTipo(evento.target.value as TipoCategoria)
                    }
                    disabled={salvando}
                    style={{
                      minHeight: 44,
                      borderRadius: 12,
                    }}
                  >
                    <option value="despesa">Despesa</option>
                    <option value="receita">Receita</option>
                    <option value="ambos">Receita e despesa</option>
                  </select>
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
                  ) : categoriaEditando ? (
                    <Save size={18} />
                  ) : (
                    <Plus size={18} />
                  )}

                  {salvando
                    ? "Salvando..."
                    : categoriaEditando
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