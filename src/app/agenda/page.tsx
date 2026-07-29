"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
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
import { CalendarDays, CheckCircle2, Edit3, Plus, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type StatusCompromisso = "pendente" | "concluido" | "cancelado";

type Compromisso = {
  id: string;
  userId: string;
  titulo: string;
  descricao?: string;
  data: string;
  hora?: string;
  local?: string;
  status: StatusCompromisso;
  createdAt?: string;
  updatedAt?: string;
};

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dataBr(data: string) {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

export default function AgendaPage() {
  const { user } = useAuth();
  const [lista, setLista] = useState<Compromisso[]>([]);
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<Compromisso | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState(hoje());
  const [hora, setHora] = useState("");
  const [local, setLocal] = useState("");
  const [status, setStatus] = useState<StatusCompromisso>("pendente");

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      query(collection(db, "compromissos"), where("userId", "==", user.uid)),
      (snap) => setLista(snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Compromisso[]),
    );
  }, [user]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return [...lista]
      .filter((item) => !filtroStatus || item.status === filtroStatus)
      .filter((item) => {
        if (!termo) return true;
        return [item.titulo, item.descricao, item.local, item.data, item.hora]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(termo));
      })
      .sort((a, b) => `${a.data}T${a.hora || "23:59"}`.localeCompare(`${b.data}T${b.hora || "23:59"}`));
  }, [busca, filtroStatus, lista]);

  function limpar() {
    setEditando(null);
    setTitulo("");
    setDescricao("");
    setData(hoje());
    setHora("");
    setLocal("");
    setStatus("pendente");
  }

  function abrirNovo() {
    limpar();
    setModal(true);
  }

  function abrirEdicao(item: Compromisso) {
    setEditando(item);
    setTitulo(item.titulo);
    setDescricao(item.descricao || "");
    setData(item.data);
    setHora(item.hora || "");
    setLocal(item.local || "");
    setStatus(item.status);
    setModal(true);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSalvando(true);
    const payload = {
      userId: user.uid,
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      data,
      hora,
      local: local.trim(),
      status,
      updatedAt: new Date().toISOString(),
    };
    try {
      if (editando) await updateDoc(doc(db, "compromissos", editando.id), payload);
      else await addDoc(collection(db, "compromissos"), { ...payload, createdAt: new Date().toISOString() });
      setModal(false);
      limpar();
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(item: Compromisso) {
    if (!confirm(`Excluir o compromisso "${item.titulo}"?`)) return;
    await deleteDoc(doc(db, "compromissos", item.id));
  }

  async function alternarConcluido(item: Compromisso) {
    await updateDoc(doc(db, "compromissos", item.id), {
      status: item.status === "concluido" ? "pendente" : "concluido",
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex justify-content-between flex-wrap gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Agenda</h1>
            <p className="text-secondary mb-0">Cadastre e acompanhe seus compromissos.</p>
          </div>
          <button className="btn btn-primary" onClick={abrirNovo}>
            <Plus size={18} className="me-2" /> Novo compromisso
          </button>
        </div>

        <div className="card border-0 shadow-sm rounded-4 mb-4">
          <div className="card-body p-4">
            <div className="row g-3">
              <div className="col-12 col-md-8">
                <label className="form-label">Buscar</label>
                <input className="form-control" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Título, descrição, local ou data" />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label">Status</label>
                <select className="form-select" value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)}>
                  <option value="">Todos</option>
                  <option value="pendente">Pendente</option>
                  <option value="concluido">Concluído</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
          {filtrados.length === 0 ? (
            <div className="text-center py-5">
              <CalendarDays size={42} className="text-secondary mb-3" />
              <h5>Nenhum compromisso encontrado</h5>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table align-middle mb-0">
                <thead><tr><th className="px-4">Data</th><th>Compromisso</th><th>Local</th><th>Status</th><th className="px-4 text-end">Ações</th></tr></thead>
                <tbody>
                  {filtrados.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4"><b>{dataBr(item.data)}</b>{item.hora && <small className="d-block text-secondary">{item.hora}</small>}</td>
                      <td><b>{item.titulo}</b>{item.descricao && <small className="d-block text-secondary">{item.descricao}</small>}</td>
                      <td>{item.local || "-"}</td>
                      <td><span className={`badge ${item.status === "concluido" ? "text-bg-success" : item.status === "cancelado" ? "text-bg-secondary" : "text-bg-warning"}`}>{item.status === "concluido" ? "Concluído" : item.status === "cancelado" ? "Cancelado" : "Pendente"}</span></td>
                      <td className="px-4"><div className="d-flex justify-content-end gap-2">
                        <button className="btn btn-sm btn-outline-success" onClick={() => alternarConcluido(item)}><CheckCircle2 size={16} /></button>
                        <button className="btn btn-sm btn-outline-primary" onClick={() => abrirEdicao(item)}><Edit3 size={16} /></button>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => excluir(item)}><Trash2 size={16} /></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {modal && (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3" style={{ background: "rgba(15,23,42,.65)", zIndex: 3000 }}>
          <div className="bg-white shadow-lg w-100 rounded-4" style={{ maxWidth: 680 }}>
            <div className="p-4 border-bottom d-flex justify-content-between"><h4 className="fw-bold mb-0">{editando ? "Editar compromisso" : "Novo compromisso"}</h4><button className="btn btn-light" onClick={() => setModal(false)}><X size={19} /></button></div>
            <form onSubmit={salvar}>
              <div className="p-4"><div className="row g-3">
                <div className="col-12"><label className="form-label">Título</label><input className="form-control" value={titulo} onChange={(e) => setTitulo(e.target.value)} required /></div>
                <div className="col-12"><label className="form-label">Descrição</label><textarea className="form-control" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
                <div className="col-md-6"><label className="form-label">Data</label><input type="date" className="form-control" value={data} onChange={(e) => setData(e.target.value)} required /></div>
                <div className="col-md-6"><label className="form-label">Horário</label><input type="time" className="form-control" value={hora} onChange={(e) => setHora(e.target.value)} /></div>
                <div className="col-md-8"><label className="form-label">Local</label><input className="form-control" value={local} onChange={(e) => setLocal(e.target.value)} /></div>
                <div className="col-md-4"><label className="form-label">Status</label><select className="form-select" value={status} onChange={(e) => setStatus(e.target.value as StatusCompromisso)}><option value="pendente">Pendente</option><option value="concluido">Concluído</option><option value="cancelado">Cancelado</option></select></div>
              </div></div>
              <div className="p-4 border-top d-flex justify-content-end gap-2"><button type="button" className="btn btn-light" onClick={() => setModal(false)}>Cancelar</button><button className="btn btn-primary" disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</button></div>
            </form>
          </div>
        </div>
      )}
    </LayoutApp>
  );
}
