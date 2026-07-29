"use client";

import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, BarChart3, Building2, CreditCard, Home, ListChecks, LogOut, PiggyBank, Tags } from "lucide-react";

const itens = [
  { href: "/dashboard", label: "Dashboard", icon: Home },
  { href: "/lancamentos", label: "Lançamentos", icon: ListChecks },
  { href: "/contas", label: "Contas", icon: Building2 },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
  { href: "/categorias", label: "Categorias", icon: Tags },
  { href: "/metas", label: "Metas", icon: PiggyBank },
  { href: "/alertas", label: "Alertas IA", icon: AlertTriangle },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
];

export default function Menu() {
  const path = usePathname();
  const router = useRouter();

  return (
    <div style={{ minHeight: "100vh", background: "#101828", color: "white", padding: 20, position: "sticky", top: 0 }}>
      <div style={{ fontWeight: 900, fontSize: 22, marginBottom: 28 }}>Meu Financeiro IA</div>
      <div style={{ display: "grid", gap: 10 }}>
        {itens.map((item) => {
          const Icon = item.icon;
          const active = path === item.href;
          return (
            <Link key={item.href} href={item.href} style={{ textDecoration: "none", color: "white" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "12px 14px", borderRadius: 14, background: active ? "linear-gradient(135deg,#2563eb,#7c3aed)" : "rgba(255,255,255,.06)" }}>
                <Icon size={18} /> {item.label}
              </div>
            </Link>
          );
        })}
      </div>
      <button className="btn btn-light w-100 mt-4" onClick={async () => { await signOut(auth); router.push("/login"); }}>
        <LogOut size={16} /> Sair
      </button>
    </div>
  );
}
