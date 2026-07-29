"use client";

import ModalLancamento, {
  LancamentoDetalhado,
} from "@/components/lancamentos/ModalLancamento";
import { PlusCircle } from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";

type Props = {
  texto?: string;
  lancamento?: LancamentoDetalhado | null;
  modo?: "novo" | "editar";
  aoSalvar?: () => void;
  className?: string;
};

export default function BotaoModalLancamento({
  texto,
  lancamento = null,
  modo = "novo",
  aoSalvar,
  className = "btn btn-primary",
}: Props) {
  const [aberta, setAberta] =
    useState(false);

  const [montado, setMontado] =
    useState(false);

  useEffect(() => {
    setMontado(true);

    return () => {
      setMontado(false);
    };
  }, []);

  useEffect(() => {
    if (!aberta) return;

    const overflowAnterior =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";

    function fecharComEscape(
      evento: KeyboardEvent,
    ) {
      if (evento.key === "Escape") {
        setAberta(false);
      }
    }

    window.addEventListener(
      "keydown",
      fecharComEscape,
    );

    return () => {
      document.body.style.overflow =
        overflowAnterior;

      window.removeEventListener(
        "keydown",
        fecharComEscape,
      );
    };
  }, [aberta]);

  function fecharModal() {
    setAberta(false);
  }

  function tratarSalvamento() {
    aoSalvar?.();
    setAberta(false);
  }

  return (
    <>
      <button
        type="button"
        className={`${className} d-flex align-items-center gap-2`}
        style={{
          minHeight: 44,
          borderRadius: 12,
          whiteSpace: "nowrap",
        }}
        onClick={() => setAberta(true)}
      >
        <PlusCircle size={19} />

        {texto ||
          (modo === "novo"
            ? "Novo lançamento"
            : "Editar lançamento")}
      </button>

      {montado &&
        aberta &&
        createPortal(
          <ModalLancamento
            aberta={aberta}
            modo={modo}
            lancamento={lancamento}
            fechar={fecharModal}
            aoSalvar={tratarSalvamento}
          />,
          document.body,
        )}
    </>
  );
}