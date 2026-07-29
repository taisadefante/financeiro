"use client";

import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { registrarGastoRapido } from "@/lib/financeiro";
import {
  Cartao,
  Categoria,
  ContaCorrente,
  FormaPagamento,
} from "@/lib/types";
import { hoje } from "@/lib/utils";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { Loader2, PlusCircle, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type Mensagem = { tipo: "sucesso" | "erro"; texto: string };

export default function LancamentoRapido() {
  const { user } = useAuth();
  const [aberta, setAberta] = useState(false);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [contas, setContas] = useState<ContaCorrente[]>([]);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);

  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState(0);
  const [categoriaId, setCategoriaId] = useState("");
  const [data, setData] = useState(hoje());
  const [formaPagamento, setFormaPagamento] =
    useState<FormaPagamento>("conta_corrente");
  const [origemId, setOrigemId] = useState("");
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    if (!user) return;
    const filtros = where("userId", "==", user.uid);
    const unsubCategorias = onSnapshot(
      query(collection(db, "categorias"), filtros),
      (snap) =>
        setCategorias(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Categoria[],
        ),
    );
    const unsubContas = onSnapshot(
      query(collection(db, "contas"), filtros),
      (snap) =>
        setContas(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })) as ContaCorrente[],
        ),
    );
    const unsubCartoes = onSnapshot(
      query(collection(db, "cartoes"), filtros),
      (snap) =>
        setCartoes(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Cartao[],
        ),
    );
    return () => {
      unsubCategorias();
      unsubContas();
      unsubCartoes();
    };
  }, [user]);

  const categoriasDespesas = useMemo(
    () =>
      categorias
        .filter((item) => item.tipo !== "receita")
        .sort((a, b) => a.nome.localeCompare(b.nome)),
    [categorias],
  );

  function limpar() {
    setDescricao("");
    setValor(0);
    setCategoriaId("");
    setData(hoje());
    setFormaPagamento("conta_corrente");
    setOrigemId("");
    setObservacao("");
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!user || salvando) return;

    const categoria = categorias.find((item) => item.id === categoriaId);
    const conta = contas.find((item) => item.id === origemId);
    const cartao = cartoes.find((item) => item.id === origemId);

    try {
      setSalvando(true);
      await registrarGastoRapido({
        userId: user.uid,
        descricao,
        valor: Number(valor),
        categoriaId,
        categoriaNome: categoria?.nome || "Sem categoria",
        data,
        formaPagamento,
        conta,
        cartao,
        observacao,
      });
      setMensagem({ tipo: "sucesso", texto: "Gasto registrado com sucesso." });
      limpar();
      setAberta(false);
    } catch (error) {
      setMensagem({
        tipo: "erro",
        texto:
          error instanceof Error
            ? error.message
            : "Não foi possível registrar o gasto.",
      });
    } finally {
      setSalvando(false);
    }
  }

  const usaCartao = formaPagamento === "cartao";

  return (
    <>
      <button
        type="button"
        className="btn btn-primary d-flex align-items-center gap-2"
        style={{ minHeight: 44, borderRadius: 12 }}
        onClick={() => setAberta(true)}
      >
        <PlusCircle size={19} />
        Lançar gasto
      </button>

      {mensagem && (
        <div
          className={`position-fixed alert ${
            mensagem.tipo === "sucesso" ? "alert-success" : "alert-danger"
          } shadow`}
          style={{ right: 20, top: 20, zIndex: 3000 }}
        >
          {mensagem.texto}
          <button
            className="btn-close ms-3"
            onClick={() => setMensagem(null)}
          />
        </div>
      )}

      {aberta && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(15,23,42,.65)", zIndex: 2000 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !salvando) setAberta(false);
          }}
        >
          <div
            className="bg-white shadow-lg w-100"
            style={{ maxWidth: 680, borderRadius: 22, overflow: "hidden" }}
          >
            <div className="d-flex justify-content-between align-items-center p-4 border-bottom">
              <div>
                <h4 className="fw-bold mb-1">Lançar gasto rápido</h4>
                <p className="text-secondary mb-0">
                  Registre alimentação, transporte, mercado e outros gastos.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-light"
                onClick={() => setAberta(false)}
                disabled={salvando}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={salvar}>
              <div className="p-4">
                <div className="row g-3">
                  <div className="col-12">
                    <label className="form-label fw-semibold">Descrição</label>
                    <input
                      className="form-control"
                      value={descricao}
                      onChange={(e) => setDescricao(e.target.value)}
                      placeholder="Ex.: Almoço, Uber, farmácia"
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Valor</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      className="form-control"
                      value={valor || ""}
                      onChange={(e) => setValor(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Data</label>
                    <input
                      type="date"
                      className="form-control"
                      value={data}
                      onChange={(e) => setData(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Categoria</label>
                    <select
                      className="form-select"
                      value={categoriaId}
                      onChange={(e) => setCategoriaId(e.target.value)}
                      required
                    >
                      <option value="">Selecione</option>
                      {categoriasDespesas.map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">
                      Forma de pagamento
                    </label>
                    <select
                      className="form-select"
                      value={formaPagamento}
                      onChange={(e) => {
                        setFormaPagamento(e.target.value as FormaPagamento);
                        setOrigemId("");
                      }}
                    >
                      <option value="conta_corrente">Conta corrente</option>
                      <option value="pix">PIX</option>
                      <option value="dinheiro">Dinheiro</option>
                      <option value="boleto">Boleto</option>
                      <option value="cartao">Cartão de crédito</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">
                      {usaCartao ? "Cartão" : "Conta"}
                    </label>
                    <select
                      className="form-select"
                      value={origemId}
                      onChange={(e) => setOrigemId(e.target.value)}
                      required
                    >
                      <option value="">Selecione</option>
                      {(usaCartao ? cartoes : contas).map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">Observação</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      value={observacao}
                      onChange={(e) => setObservacao(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="p-4 border-top d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-light"
                  disabled={salvando}
                  onClick={() => setAberta(false)}
                >
                  Cancelar
                </button>
                <button className="btn btn-primary" disabled={salvando}>
                  {salvando && <Loader2 size={17} className="me-2 spin-icon" />}
                  Registrar gasto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx global>{`
        .spin-icon {
          animation: spin 0.8s linear infinite;
        }
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </>
  );
}
