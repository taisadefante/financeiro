"use client";

import BotaoModalLancamento from "@/components/lancamentos/BotaoModalLancamento";
import Menu from "@/components/Menu";
import { Bell, Menu as MenuIcon, Search } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";

type Props = {
  children: ReactNode;
};

export default function LayoutApp({ children }: Props) {
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    function atualizar() {
      const valor = window.innerWidth < 992;
      setMobile(valor);

      if (!valor) {
        setMenuMobileAberto(false);
      }
    }

    atualizar();
    window.addEventListener("resize", atualizar);

    return () => window.removeEventListener("resize", atualizar);
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        background: "#f5f7fb",
      }}
    >
      <Menu
        mobileAberto={menuMobileAberto}
        fecharMobile={() => setMenuMobileAberto(false)}
      />

      <div style={{ flex: 1, minWidth: 0, minHeight: "100vh" }}>
        <header
          className="position-sticky top-0"
          style={{
            height: 78,
            zIndex: 1000,
            background: "rgba(255,255,255,.94)",
            backdropFilter: "blur(16px)",
            borderBottom: "1px solid #e5e7eb",
          }}
        >
          <div
            className="h-100 d-flex align-items-center justify-content-between gap-3"
            style={{ padding: mobile ? "0 16px" : "0 28px" }}
          >
            <div className="d-flex align-items-center gap-3 min-w-0">
              {mobile && (
                <button
                  type="button"
                  className="btn btn-light d-flex align-items-center justify-content-center"
                  style={{ width: 44, height: 44, borderRadius: 13 }}
                  onClick={() => setMenuMobileAberto(true)}
                >
                  <MenuIcon size={21} />
                </button>
              )}

              <div
                className="d-none d-md-flex align-items-center"
                style={{ maxWidth: 360, width: "32vw" }}
              >
                <div className="input-group">
                  <span className="input-group-text bg-white border-end-0">
                    <Search size={17} />
                  </span>
                  <input
                    className="form-control border-start-0"
                    placeholder="Buscar no sistema"
                  />
                </div>
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              <BotaoModalLancamento
                texto={mobile ? "Novo" : "Novo lançamento"}
                className="btn btn-primary"
              />

              <button
                type="button"
                className="btn btn-light d-flex align-items-center justify-content-center"
                style={{ width: 44, height: 44, borderRadius: 13 }}
                title="Notificações"
              >
                <Bell size={19} />
              </button>
            </div>
          </div>
        </header>

        <main
          style={{
            padding: mobile ? "20px 14px 32px" : "28px 30px 40px",
          }}
        >
          {children}
        </main>
      </div>

      <style jsx global>{`
        body {
          overflow-x: hidden;
        }

        .min-w-0 {
          min-width: 0;
        }
      `}</style>
    </div>
  );
}