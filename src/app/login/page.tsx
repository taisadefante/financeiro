"use client";

import { auth } from "@/lib/firebase";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [cadastro, setCadastro] = useState(false);
  const [erro, setErro] = useState("");
  const router = useRouter();

  async function entrar() {
    try {
      setErro("");
      if (cadastro) await createUserWithEmailAndPassword(auth, email, senha);
      else await signInWithEmailAndPassword(auth, email, senha);
      router.push("/dashboard");
    } catch {
      setErro("Não foi possível acessar. Confira e-mail, senha ou crie uma conta.");
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#0f172a,#2563eb,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div className="card shadow-lg" style={{ width: "100%", maxWidth: 460, border: 0, borderRadius: 24, overflow: "hidden" }}>
        <div style={{ padding: 34 }}>
          <h1 style={{ fontWeight: 900, color: "#101828" }}>Meu Financeiro IA</h1>
          <p style={{ color: "#667085" }}>Controle gastos, metas, cartão e veja onde economizar.</p>
          {erro && <div className="alert alert-danger">{erro}</div>}
          <label className="form-label fw-bold">E-mail</label>
          <input className="form-control mb-3" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
          <label className="form-label fw-bold">Senha</label>
          <input className="form-control mb-3" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="mínimo 6 caracteres" />
          <button className="btn btn-primary w-100 py-2 fw-bold" onClick={entrar}>{cadastro ? "Criar conta" : "Entrar"}</button>
          <button className="btn btn-link w-100 mt-2" onClick={() => setCadastro(!cadastro)}>{cadastro ? "Já tenho conta" : "Criar nova conta"}</button>
        </div>
      </div>
    </div>
  );
}
