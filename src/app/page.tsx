"use client";

import LayoutApp from "@/components/LayoutApp";
import LancamentoRapido from "@/components/LancamentoRapido";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Lancamento, MetaMensal, MovimentacaoFinanceira } from "@/lib/types";
import { gerarAnaliseIA, mesAtual, moeda } from "@/lib/utils";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { CircleDollarSign, PiggyBank, ReceiptText, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export default function DashboardPage() {
  const { user } = useAuth();
  const [mes, setMes] = useState(mesAtual());
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [metas, setMetas] = useState<MetaMensal[]>([]);
  const [movimentacoes, setMovimentacoes] = useState<MovimentacaoFinanceira[]>([]);

  useEffect(() => {
    if (!user) return;
    const filtro = where("userId", "==", user.uid);
    const u1 = onSnapshot(query(collection(db, "lancamentos"), filtro), (snap) =>
      setLancamentos(snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Lancamento[]),
    );
    const u2 = onSnapshot(query(collection(db, "metas"), filtro), (snap) =>
      setMetas(snap.docs.map((d) => ({ id: d.id, ...d.data() })) as MetaMensal[]),
    );
    const u3 = onSnapshot(query(collection(db, "movimentacoes"), filtro), (snap) =>
      setMovimentacoes(snap.docs.map((d) => ({ id: d.id, ...d.data() })) as MovimentacaoFinanceira[]),
    );
    return () => { u1(); u2(); u3(); };
  }, [user]);

  const lancamentosMes = useMemo(() => lancamentos.filter((i) => i.mes === mes), [lancamentos, mes]);
  const metasMes = useMemo(() => metas.filter((i) => i.mes === mes), [metas, mes]);
  const analise = useMemo(() => gerarAnaliseIA(lancamentosMes, metasMes), [lancamentosMes, metasMes]);

  const fluxoCaixa = useMemo(() =>
    movimentacoes
      .filter((i) => i.mes === mes && !i.estornada && i.tipo !== "compra_cartao")
      .reduce((saldo, i) => {
        if (i.tipo === "entrada") return saldo + Number(i.valor);
        if (["saida", "pagamento_fatura"].includes(i.tipo)) return saldo - Number(i.valor);
        return saldo;
      }, 0), [movimentacoes, mes]);

  const cards = [
    { titulo: "Receitas", valor: analise.totalReceitas, classe: "text-success", icone: <TrendingUp /> },
    { titulo: "Despesas", valor: analise.totalDespesas, classe: "text-danger", icone: <TrendingDown /> },
    { titulo: "Guardado", valor: analise.totalPoupanca, classe: "text-primary", icone: <PiggyBank /> },
    { titulo: "Fluxo de caixa", valor: fluxoCaixa, classe: fluxoCaixa >= 0 ? "text-success" : "text-danger", icone: <CircleDollarSign /> },
  ];

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-4">
          <div><h1 className="fw-bold mb-1">Dashboard financeiro</h1><p className="text-secondary mb-0">Orçamento e dinheiro efetivamente movimentado.</p></div>
          <div className="d-flex gap-2"><LancamentoRapido /><input type="month" className="form-control" value={mes} onChange={(e) => setMes(e.target.value)} /></div>
        </div>

        <div className="row g-3 mb-4">
          {cards.map((card) => <div className="col-12 col-md-6 col-xl-3" key={card.titulo}><div className="card border-0 shadow-sm rounded-4 h-100"><div className="card-body p-4 d-flex justify-content-between"><div><small className="text-secondary">{card.titulo}</small><h4 className={`fw-bold mt-2 ${card.classe}`}>{moeda(card.valor)}</h4></div><div className={card.classe}>{card.icone}</div></div></div></div>)}
        </div>

        <div className="row g-4">
          <div className="col-12 col-xl-7"><div className="card border-0 shadow-sm rounded-4 h-100"><div className="card-body p-4"><h4 className="fw-bold">Onde você mais gasta</h4><p className="text-secondary">Compras e despesas por competência.</p>{analise.ranking.map(([nome, valor], indice) => <div className="mb-3" key={nome}><div className="d-flex justify-content-between"><strong>{indice + 1}. {nome}</strong><strong>{moeda(valor)}</strong></div><div className="progress mt-2" style={{ height: 8 }}><div className="progress-bar" style={{ width: `${Math.min(100, (valor / Math.max(analise.totalDespesas, 1)) * 100)}%` }} /></div></div>)}{!analise.ranking.length && <div className="text-center text-secondary py-5"><ReceiptText size={42} className="mb-3" /><div>Nenhum gasto neste mês.</div></div>}</div></div></div>
          <div className="col-12 col-xl-5"><div className="card border-0 shadow-sm rounded-4 mb-4"><div className="card-body p-4"><h4 className="fw-bold">Resumo</h4><div className="d-flex justify-content-between border-bottom py-2"><span>Saldo orçamentário</span><strong>{moeda(analise.saldo)}</strong></div><div className="d-flex justify-content-between py-2"><span>Fluxo real</span><strong>{moeda(fluxoCaixa)}</strong></div></div></div><div className="card border-0 shadow-sm rounded-4"><div className="card-body p-4"><h4 className="fw-bold">Alertas de metas</h4>{analise.alertas.map((a) => <div className="alert alert-warning mb-2" key={a.categoria}>{a.texto}</div>)}{!analise.alertas.length && <p className="text-secondary mb-0">Nenhum alerta no momento.</p>}</div></div></div>
        </div>
      </div>
    </LayoutApp>
  );
}
