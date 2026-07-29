"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { calcularSaldoConta } from "@/lib/financeiro";
import { ContaCorrente, MovimentacaoFinanceira } from "@/lib/types";
import { moeda } from "@/lib/utils";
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
import { Edit3, Plus, Trash2, WalletCards, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

export default function ContasPage() {
  const { user } = useAuth();
  const [contas, setContas] = useState<ContaCorrente[]>([]);
  const [movimentacoes, setMovimentacoes] = useState<MovimentacaoFinanceira[]>([]);
  const [aberta, setAberta] = useState(false);
  const [editando, setEditando] = useState<ContaCorrente | null>(null);
  const [nome, setNome] = useState("");
  const [banco, setBanco] = useState("");
  const [saldoInicial, setSaldoInicial] = useState(0);
  const [tipo, setTipo] =
    useState<NonNullable<ContaCorrente["tipo"]>>("corrente");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!user) return;
    const filtro = where("userId", "==", user.uid);
    const u1 = onSnapshot(query(collection(db, "contas"), filtro), (snap) =>
      setContas(
        snap.docs.map((d) => ({ id: d.id, ...d.data() })) as ContaCorrente[],
      ),
    );
    const u2 = onSnapshot(
      query(collection(db, "movimentacoes"), filtro),
      (snap) =>
        setMovimentacoes(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as MovimentacaoFinanceira[],
        ),
    );
    return () => {
      u1();
      u2();
    };
  }, [user]);

  const saldos = useMemo(
    () =>
      Object.fromEntries(
        contas.map((conta) => [
          conta.id,
          calcularSaldoConta(conta, movimentacoes),
        ]),
      ) as Record<string, number>,
    [contas, movimentacoes],
  );

  const saldoTotal = Object.values(saldos).reduce((a, b) => a + b, 0);

  function limpar() {
    setEditando(null);
    setNome("");
    setBanco("");
    setSaldoInicial(0);
    setTipo("corrente");
  }

  function abrir(conta?: ContaCorrente) {
    if (conta) {
      setEditando(conta);
      setNome(conta.nome);
      setBanco(conta.banco || "");
      setSaldoInicial(Number(conta.saldoInicial || 0));
      setTipo(conta.tipo || "corrente");
    } else {
      limpar();
    }
    setAberta(true);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!user || salvando) return;
    try {
      setSalvando(true);
      const dados = {
        nome: nome.trim(),
        banco: banco.trim(),
        saldoInicial: Number(saldoInicial || 0),
        tipo,
        ativa: true,
        updatedAt: new Date().toISOString(),
      };
      if (editando) {
        await updateDoc(doc(db, "contas", editando.id), dados);
      } else {
        await addDoc(collection(db, "contas"), {
          ...dados,
          userId: user.uid,
          createdAt: new Date().toISOString(),
        });
      }
      setAberta(false);
      limpar();
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(conta: ContaCorrente) {
    const vinculada = movimentacoes.some(
      (item) =>
        item.contaOrigemId === conta.id || item.contaDestinoId === conta.id,
    );
    if (vinculada) {
      alert("A conta possui movimentações e não pode ser excluída.");
      return;
    }
    if (confirm(`Excluir a conta "${conta.nome}"?`)) {
      await deleteDoc(doc(db, "contas", conta.id));
    }
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-md-row justify-content-between gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Contas</h1>
            <p className="text-secondary mb-0">
              O saldo é calculado pelo extrato de movimentações.
            </p>
          </div>
          <div className="d-flex gap-2">
            <div className="bg-white shadow-sm px-4 py-3 rounded-4">
              <small className="text-secondary d-block">Saldo total</small>
              <strong className={saldoTotal >= 0 ? "text-success" : "text-danger"}>
                {moeda(saldoTotal)}
              </strong>
            </div>
            <button className="btn btn-primary" onClick={() => abrir()}>
              <Plus size={18} className="me-2" /> Nova conta
            </button>
          </div>
        </div>

        <div className="row g-3">
          {contas.map((conta) => (
            <div className="col-12 col-md-6 col-xl-4" key={conta.id}>
              <div className="card border-0 shadow-sm h-100 rounded-4">
                <div className="card-body p-4">
                  <div className="d-flex justify-content-between">
                    <WalletCards size={28} className="text-primary" />
                    <div>
                      <button className="btn btn-sm btn-light me-2" onClick={() => abrir(conta)}>
                        <Edit3 size={16} />
                      </button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => excluir(conta)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <h5 className="fw-bold mt-3 mb-1">{conta.nome}</h5>
                  <div className="text-secondary">{conta.banco || "Sem banco"}</div>
                  <hr />
                  <small className="text-secondary">Saldo atual</small>
                  <h3 className={saldos[conta.id] >= 0 ? "text-success" : "text-danger"}>
                    {moeda(saldos[conta.id] || 0)}
                  </h3>
                  <small className="text-secondary">
                    Saldo inicial: {moeda(conta.saldoInicial)}
                  </small>
                </div>
              </div>
            </div>
          ))}
        </div>

        {!contas.length && (
          <div className="bg-white shadow-sm rounded-4 text-center p-5">
            <WalletCards size={45} className="text-secondary mb-3" />
            <h5>Nenhuma conta cadastrada</h5>
          </div>
        )}
      </div>

      {aberta && (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(15,23,42,.65)", zIndex: 2000 }}>
          <form className="bg-white shadow-lg w-100 rounded-4" style={{ maxWidth: 560 }} onSubmit={salvar}>
            <div className="p-4 border-bottom d-flex justify-content-between">
              <h4 className="fw-bold mb-0">{editando ? "Editar conta" : "Nova conta"}</h4>
              <button type="button" className="btn btn-light" onClick={() => setAberta(false)}>
                <X size={19} />
              </button>
            </div>
            <div className="p-4 row g-3">
              <div className="col-12">
                <label className="form-label">Nome</label>
                <input className="form-control" value={nome} onChange={(e) => setNome(e.target.value)} required />
              </div>
              <div className="col-md-6">
                <label className="form-label">Banco</label>
                <input className="form-control" value={banco} onChange={(e) => setBanco(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
                  <option value="corrente">Conta corrente</option>
                  <option value="poupanca">Poupança</option>
                  <option value="carteira">Carteira</option>
                  <option value="investimento">Investimento</option>
                </select>
              </div>
              <div className="col-12">
                <label className="form-label">Saldo inicial</label>
                <input type="number" step="0.01" className="form-control" value={saldoInicial} onChange={(e) => setSaldoInicial(Number(e.target.value))} />
              </div>
            </div>
            <div className="p-4 border-top text-end">
              <button className="btn btn-primary" disabled={salvando}>Salvar conta</button>
            </div>
          </form>
        </div>
      )}
    </LayoutApp>
  );
}
