"use client";

import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  CreditCard,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  PiggyBank,
  Tags,
  WalletCards,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

const itens = [
  { href: "/painel", label: "Painel", icon: Home },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/lancamentos", label: "Lançamentos", icon: ListChecks },
  { href: "/contas", label: "Contas", icon: Building2 },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
  { href: "/categorias", label: "Categorias", icon: Tags },
  { href: "/metas", label: "Metas", icon: PiggyBank },
  { href: "/alertas", label: "Alertas IA", icon: AlertTriangle },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
];

type Props = {
  mobileAberto?: boolean;
  fecharMobile?: () => void;
};

export default function Menu({
  mobileAberto = false,
  fecharMobile,
}: Props) {
  const path = usePathname();
  const router = useRouter();

  const [expandido, setExpandido] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    function atualizar() {
      const ehMobile = window.innerWidth < 992;
      setMobile(ehMobile);

      if (ehMobile) {
        setExpandido(false);
      }
    }

    atualizar();
    window.addEventListener("resize", atualizar);

    return () => {
      window.removeEventListener("resize", atualizar);
    };
  }, []);

  async function sair() {
    await signOut(auth);
    setExpandido(false);
    fecharMobile?.();
    router.replace("/login");
  }

  function clicarItem() {
    setExpandido(false);
    fecharMobile?.();
  }

  const aberto = mobile || expandido;
  const largura = mobile ? 280 : expandido ? 280 : 82;

  return (
    <>
      {mobile && mobileAberto && (
        <button
          type="button"
          aria-label="Fechar menu"
          className="position-fixed top-0 start-0 w-100 h-100 border-0"
          style={{
            background: "rgba(15,23,42,.55)",
            zIndex: 1090,
          }}
          onClick={fecharMobile}
        />
      )}

      <aside
        onMouseEnter={() => {
          if (!mobile) setExpandido(true);
        }}
        onMouseLeave={() => {
          if (!mobile) setExpandido(false);
        }}
        style={{
          width: largura,
          minWidth: largura,
          maxWidth: largura,
          height: "100vh",
          background: "linear-gradient(180deg,#101828 0%,#111827 100%)",
          color: "white",
          position: mobile ? "fixed" : "sticky",
          top: 0,
          left: mobile ? (mobileAberto ? 0 : -290) : 0,
          zIndex: 1100,
          transition:
            "width .24s ease, min-width .24s ease, max-width .24s ease, left .24s ease",
          boxShadow: "10px 0 30px rgba(15,23,42,.12)",
          overflowX: "hidden",
          overflowY: "hidden",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
        }}
      >
        <div
          className="d-flex align-items-center"
          style={{
            height: 78,
            minHeight: 78,
            padding: "0 20px",
            borderBottom: "1px solid rgba(255,255,255,.08)",
            gap: 12,
            overflow: "hidden",
          }}
        >
          <div
            className="d-flex align-items-center justify-content-center flex-shrink-0"
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              background: "linear-gradient(135deg,#2563eb,#7c3aed)",
            }}
          >
            <WalletCards size={22} />
          </div>

          {aberto && (
            <div
              style={{
                minWidth: 0,
                whiteSpace: "nowrap",
                overflow: "hidden",
              }}
            >
              <div style={{ fontWeight: 900, fontSize: 18 }}>
                Meu Financeiro
              </div>
              <small style={{ color: "rgba(255,255,255,.58)" }}>
                Inteligência financeira
              </small>
            </div>
          )}

          {mobile && (
            <button
              type="button"
              aria-label="Fechar menu"
              className="btn btn-sm ms-auto flex-shrink-0"
              style={{
                color: "white",
                background: "rgba(255,255,255,.08)",
              }}
              onClick={fecharMobile}
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav
          className="menu-navegacao"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overflowX: "hidden",
            padding: "16px 12px",
          }}
        >
          <div
            style={{
              display: "grid",
              gap: 8,
              width: "100%",
              minWidth: 0,
            }}
          >
            {itens.map((item) => {
              const Icon = item.icon;
              const active =
                path === item.href ||
                (item.href !== "/" && path.startsWith(`${item.href}/`));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={clicarItem}
                  title={!aberto ? item.label : undefined}
                  style={{
                    textDecoration: "none",
                    color: "white",
                    display: "block",
                    width: "100%",
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      minWidth: 0,
                      minHeight: 48,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: aberto ? "flex-start" : "center",
                      gap: aberto ? 13 : 0,
                      padding: aberto ? "10px 14px" : "10px 0",
                      borderRadius: 14,
                      background: active
                        ? "linear-gradient(135deg,#2563eb,#7c3aed)"
                        : "transparent",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                    }}
                  >
                    <Icon size={20} style={{ flexShrink: 0 }} />

                    {aberto && (
                      <span
                        style={{
                          minWidth: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {item.label}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </nav>

        <div
          style={{
            padding: 12,
            borderTop: "1px solid rgba(255,255,255,.08)",
            overflow: "hidden",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="btn w-100 d-flex align-items-center"
            onClick={sair}
            title={!aberto ? "Sair" : undefined}
            style={{
              width: "100%",
              minWidth: 0,
              minHeight: 48,
              borderRadius: 14,
              color: "white",
              background: "rgba(255,255,255,.07)",
              gap: aberto ? 13 : 0,
              padding: aberto ? "10px 14px" : "10px 0",
              justifyContent: aberto ? "flex-start" : "center",
              overflow: "hidden",
              whiteSpace: "nowrap",
            }}
          >
            <LogOut size={20} style={{ flexShrink: 0 }} />
            {aberto && <span>Sair</span>}
          </button>
        </div>
      </aside>

      <style jsx global>{`
        .menu-navegacao {
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
        }

        .menu-navegacao::-webkit-scrollbar {
          width: 5px;
          height: 0;
        }

        .menu-navegacao::-webkit-scrollbar-track {
          background: transparent;
        }

        .menu-navegacao::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.18);
          border-radius: 999px;
        }

        .menu-navegacao::-webkit-scrollbar-horizontal {
          display: none;
          height: 0;
        }
      `}</style>
    </>
  );
}