"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { ArrowLeft, ArrowRight, CalendarDays, CircleDollarSign, WalletCards } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Compromisso = {
  id: string;
  titulo: string;
  descricao?: string;
  data: string;
  hora?: string;
  local?: string;
  status?: string;
};

type Lancamento = {
  id: string;
  descricao?: string;
  valor?: number;
  tipo?: string;
  data?: string;
  vencimento?: string;
  dataVencimento?: string;
  competenciaFatura?: string;
  faturaMes?: string;
  mes?: string;
  cartaoNome?: string;
  contaNome?: string;
};

type Evento = {
  id: string;
  tipo: "compromisso" | "pagamento";
  titulo: string;
  data: string;
  hora?: string;
  detalhe?: string;
  valor?: number;
};

const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const semana = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dataBr(data: string) {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

function moeda(valor: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor || 0);
}

function dataLancamento(item: Lancamento) {
  const completa = item.dataVencimento || item.vencimento || item.data || "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(completa)) return completa;
  const competencia = item.competenciaFatura || item.faturaMes || item.mes || "";
  return /^\d{4}-\d{2}$/.test(competencia) ? `${competencia}-01` : "";
}

export default function PainelPage() {
  const { user } = useAuth();
  const agora = new Date();
  const [ano, setAno] = useState(agora.getFullYear());
  const [mes, setMes] = useState(agora.getMonth());
  const [selecionada, setSelecionada] = useState(iso(agora));
  const [compromissos, setCompromissos] = useState<Compromisso[]>([]);
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);

  useEffect(() => {
    if (!user) return;
    const filtro = where("userId", "==", user.uid);
    const u1 = onSnapshot(query(collection(db, "compromissos"), filtro), (s) => setCompromissos(s.docs.map((d) => ({ id: d.id, ...d.data() })) as Compromisso[]));
    const u2 = onSnapshot(query(collection(db, "lancamentos"), filtro), (s) => setLancamentos(s.docs.map((d) => ({ id: d.id, ...d.data() })) as Lancamento[]));
    return () => { u1(); u2(); };
  }, [user]);

  const eventos = useMemo<Evento[]>(() => {
    const agenda: Evento[] = compromissos
      .filter((c) => c.data && c.status !== "cancelado")
      .map((c) => ({ id: c.id, tipo: "compromisso", titulo: c.titulo, data: c.data, hora: c.hora, detalhe: c.local || c.descricao }));

    const pagamentos: Evento[] = lancamentos
      .filter((l) => !["receita", "entrada"].includes(String(l.tipo || "").toLowerCase()))
      .map((l) => ({ id: l.id, tipo: "pagamento", titulo: l.descricao || "Pagamento", data: dataLancamento(l), valor: Number(l.valor || 0), detalhe: l.cartaoNome || l.contaNome }))
      .filter((e) => e.data);

    return [...agenda, ...pagamentos];
  }, [compromissos, lancamentos]);

  const mapa = useMemo(() => {
    const m = new Map<string, Evento[]>();
    eventos.forEach((e) => m.set(e.data, [...(m.get(e.data) || []), e]));
    return m;
  }, [eventos]);

  const dias = useMemo(() => {
    const primeiro = new Date(ano, mes, 1);
    const ultimo = new Date(ano, mes + 1, 0);
    const inicio = new Date(ano, mes, 1 - primeiro.getDay());
    const fim = new Date(ano, mes, ultimo.getDate() + (6 - ultimo.getDay()));
    const lista: Date[] = [];
    const cursor = new Date(inicio);
    while (cursor <= fim) { lista.push(new Date(cursor)); cursor.setDate(cursor.getDate() + 1); }
    return lista;
  }, [ano, mes]);

  const eventosDia = mapa.get(selecionada) || [];
  const prefixo = `${ano}-${String(mes + 1).padStart(2, "0")}`;
  const eventosMes = eventos.filter((e) => e.data.startsWith(prefixo));
  const qtdCompromissos = eventosMes.filter((e) => e.tipo === "compromisso").length;
  const pagamentosMes = eventosMes.filter((e) => e.tipo === "pagamento");
  const totalPagamentos = pagamentosMes.reduce((s, e) => s + Number(e.valor || 0), 0);

  function mudarMes(delta: number) {
    const d = new Date(ano, mes + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth());
    setSelecionada(iso(d));
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex justify-content-between flex-wrap gap-3 mb-4">
          <div><h1 className="fw-bold mb-1">Painel</h1><p className="text-secondary mb-0">Calendário de compromissos e pagamentos.</p></div>
          <div className="d-flex gap-2"><Link href="/agenda" className="btn btn-outline-primary"><CalendarDays size={18} className="me-2" />Agenda</Link><Link href="/lancamentos" className="btn btn-primary"><CircleDollarSign size={18} className="me-2" />Novo lançamento</Link></div>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-md-4"><div className="card border-0 shadow-sm rounded-4"><div className="card-body p-4"><small className="text-secondary">Compromissos no mês</small><h2 className="fw-bold mb-0 mt-2">{qtdCompromissos}</h2></div></div></div>
          <div className="col-md-4"><div className="card border-0 shadow-sm rounded-4"><div className="card-body p-4"><small className="text-secondary">Pagamentos no mês</small><h2 className="fw-bold mb-0 mt-2">{pagamentosMes.length}</h2></div></div></div>
          <div className="col-md-4"><div className="card border-0 shadow-sm rounded-4"><div className="card-body p-4"><small className="text-secondary">Total de pagamentos</small><h2 className="fw-bold text-danger mb-0 mt-2">{moeda(totalPagamentos)}</h2></div></div></div>
        </div>

        <div className="row g-4">
          <div className="col-12 col-xl-8"><div className="card border-0 shadow-sm rounded-4"><div className="card-body p-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
              <div><h4 className="fw-bold mb-2">{meses[mes]} de {ano}</h4><div className="d-flex gap-3 flex-wrap"><small><span style={{display:"inline-block",width:10,height:10,borderRadius:"50%",background:"#2563eb",marginRight:6}}/>Compromisso</small><small><span style={{display:"inline-block",width:10,height:10,borderRadius:"50%",background:"#ef4444",marginRight:6}}/>Pagamento</small><small><span style={{display:"inline-block",width:10,height:10,borderRadius:"50%",background:"linear-gradient(135deg,#2563eb 50%,#ef4444 50%)",marginRight:6}}/>Ambos</small></div></div>
              <div className="d-flex gap-2"><button className="btn btn-light" onClick={() => mudarMes(-1)}><ArrowLeft size={18}/></button><button className="btn btn-outline-primary" onClick={() => { const h = new Date(); setAno(h.getFullYear()); setMes(h.getMonth()); setSelecionada(iso(h)); }}>Hoje</button><button className="btn btn-light" onClick={() => mudarMes(1)}><ArrowRight size={18}/></button></div>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:6}}>
              {semana.map((d) => <div key={d} className="text-center text-secondary fw-semibold py-2">{d}</div>)}
              {dias.map((d) => {
                const data = iso(d); const ev = mapa.get(data) || [];
                const comp = ev.some((e) => e.tipo === "compromisso"); const pag = ev.some((e) => e.tipo === "pagamento");
                const cor = comp && pag ? "linear-gradient(135deg,#2563eb 50%,#ef4444 50%)" : comp ? "#2563eb" : pag ? "#ef4444" : "transparent";
                return <button key={data} onClick={() => setSelecionada(data)} style={{position:"relative",minHeight:86,border:data===selecionada?"2px solid #2563eb":"1px solid #e4e7ec",borderRadius:14,background:data===iso(new Date())?"#eff6ff":"white",padding:9,textAlign:"left",opacity:d.getMonth()===mes?1:.45}}><b>{d.getDate()}</b>{ev.length>0&&<><span style={{position:"absolute",top:10,right:10,width:11,height:11,borderRadius:"50%",background:cor}}/><small className="d-block mt-3">{ev.length} evento{ev.length!==1?"s":""}</small></>}</button>;
              })}
            </div>
          </div></div></div>

          <div className="col-12 col-xl-4"><div className="card border-0 shadow-sm rounded-4"><div className="card-body p-4"><h5 className="fw-bold">{dataBr(selecionada)}</h5><p className="text-secondary">Eventos desta data.</p>{eventosDia.length===0?<div className="text-center py-4"><CalendarDays size={38} className="text-secondary mb-3"/><p className="text-secondary mb-0">Nenhum evento.</p></div>:<div className="d-grid gap-3">{eventosDia.map((e)=><div key={`${e.tipo}-${e.id}`} className="border rounded-4 p-3" style={{borderLeft:e.tipo==="compromisso"?"5px solid #2563eb":"5px solid #ef4444"}}><div className="d-flex justify-content-between"><b>{e.titulo}</b>{e.tipo==="compromisso"?<CalendarDays size={18} className="text-primary"/>:<WalletCards size={18} className="text-danger"/>}</div>{e.hora&&<small className="d-block text-secondary mt-2">{e.hora}</small>}{e.valor!==undefined&&<b className="d-block text-danger mt-2">{moeda(e.valor)}</b>}{e.detalhe&&<small className="d-block text-secondary mt-1">{e.detalhe}</small>}</div>)}</div>}</div></div></div>
        </div>
      </div>
    </LayoutApp>
  );
}
