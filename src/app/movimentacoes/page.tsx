"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { calcularSaldoConta, transferirEntreContas } from "@/lib/financeiro";
import { ContaCorrente, MovimentacaoFinanceira } from "@/lib/types";
import { mesAtual, moeda, hoje } from "@/lib/utils";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { ArrowRightLeft, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

export default function MovimentacoesPage() {
  const { user } = useAuth();
  const [movimentacoes, setMovimentacoes] = useState<MovimentacaoFinanceira[]>([]);
  const [contas, setContas] = useState<ContaCorrente[]>([]);
  const [mes, setMes] = useState(mesAtual());
  const [modal, setModal] = useState(false);
  const [origemId, setOrigemId] = useState("");
  const [destinoId, setDestinoId] = useState("");
  const [valor, setValor] = useState(0);
  const [data, setData] = useState(hoje());
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    if (!user) return;
    const filtro = where("userId", "==", user.uid);
    const u1 = onSnapshot(query(collection(db, "movimentacoes"), filtro), (snap) =>
      setMovimentacoes(snap.docs.map((d) => ({ id: d.id, ...d.data() })) as MovimentacaoFinanceira[]),
    );
    const u2 = onSnapshot(query(collection(db, "contas"), filtro), (snap) =>
      setContas(snap.docs.map((d) => ({ id: d.id, ...d.data() })) as ContaCorrente[]),
    );
    return () => { u1(); u2(); };
  }, [user]);

  const lista = useMemo(() => movimentacoes.filter((i) => i.mes === mes).sort((a, b) => b.data.localeCompare(a.data)), [movimentacoes, mes]);

  async function transferir(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const origem = contas.find((c) => c.id === origemId);
    const destino = contas.find((c) => c.id === destinoId);
    if (!origem || !destino) return;
    const saldo = calcularSaldoConta(origem, movimentacoes);
    if (valor > saldo && !confirm("O valor é maior que o saldo atual. Continuar?")) return;
    try {
      await transferirEntreContas({ userId: user.uid, contaOrigem: origem, contaDestino: destino, valor, data, observacao });
      setModal(false); setOrigemId(""); setDestinoId(""); setValor(0); setObservacao("");
    } catch (error) { alert(error instanceof Error ? error.message : "Erro."); }
  }

  const sinal = (item: MovimentacaoFinanceira) =>
    item.tipo === "entrada" ? "+" :
    ["saida", "pagamento_fatura"].includes(item.tipo) ? "-" : "";

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-md-row justify-content-between gap-3 mb-4">
          <div><h1 className="fw-bold mb-1">Movimentações</h1><p className="text-secondary mb-0">Extrato central de entradas, saídas, cartão e transferências.</p></div>
          <div className="d-flex gap-2"><input type="month" className="form-control" value={mes} onChange={(e) => setMes(e.target.value)} /><button className="btn btn-primary" onClick={() => setModal(true)}><ArrowRightLeft size={18} className="me-2" /> Transferir</button></div>
        </div>
        <div className="bg-white shadow-sm rounded-4 overflow-hidden">
          {lista.map((item) => <div className={`p-3 border-bottom d-flex justify-content-between gap-3 ${item.estornada ? "opacity-50" : ""}`} key={item.id}><div><strong>{item.descricao}</strong><div className="small text-secondary">{item.data} • {item.contaOrigemNome || item.contaDestinoNome || item.cartaoNome || "Sem origem"} • {item.tipo}</div></div><strong className={sinal(item) === "+" ? "text-success" : sinal(item) === "-" ? "text-danger" : "text-primary"}>{sinal(item)}{moeda(item.valor)}</strong></div>)}
          {!lista.length && <div className="text-center text-secondary p-5">Nenhuma movimentação neste mês.</div>}
        </div>
      </div>
      {modal && <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3" style={{ background: "rgba(15,23,42,.65)", zIndex: 2000 }}><form className="bg-white shadow-lg rounded-4 w-100" style={{ maxWidth: 580 }} onSubmit={transferir}><div className="p-4 border-bottom d-flex justify-content-between"><h4 className="fw-bold mb-0">Transferência entre contas</h4><button type="button" className="btn btn-light" onClick={() => setModal(false)}><X size={19} /></button></div><div className="p-4 row g-3"><div className="col-12"><label className="form-label">Conta de origem</label><select className="form-select" value={origemId} onChange={(e) => setOrigemId(e.target.value)} required><option value="">Selecione</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div><div className="col-12"><label className="form-label">Conta de destino</label><select className="form-select" value={destinoId} onChange={(e) => setDestinoId(e.target.value)} required><option value="">Selecione</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div><div className="col-6"><label className="form-label">Valor</label><input type="number" step="0.01" className="form-control" value={valor || ""} onChange={(e) => setValor(Number(e.target.value))} required /></div><div className="col-6"><label className="form-label">Data</label><input type="date" className="form-control" value={data} onChange={(e) => setData(e.target.value)} /></div><div className="col-12"><label className="form-label">Observação</label><textarea className="form-control" value={observacao} onChange={(e) => setObservacao(e.target.value)} /></div><div className="col-12"><button className="btn btn-primary w-100">Confirmar transferência</button></div></div></form></div>}
    </LayoutApp>
  );
}
