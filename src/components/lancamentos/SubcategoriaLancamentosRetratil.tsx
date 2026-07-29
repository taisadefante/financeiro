"use client";

import GrupoLancamentosRetratil, {
  LancamentoDetalhado,
} from "@/components/lancamentos/GrupoLancamentosRetratil";
import { SubcategoriaFinanceira } from "@/lib/lancamentos-avancados";
import { moeda } from "@/lib/utils";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Layers3,
} from "lucide-react";
import { useMemo, useState } from "react";

type Props = {
  subcategoria: SubcategoriaFinanceira | null;
  grupos: LancamentoDetalhado[][];
  pagar: (item: LancamentoDetalhado) => void;
  editar: (item: LancamentoDetalhado) => void;
  estornar: (item: LancamentoDetalhado) => void;
  excluir: (item: LancamentoDetalhado) => void;
};

export default function SubcategoriaLancamentosRetratil({
  subcategoria,
  grupos,
  pagar,
  editar,
  estornar,
  excluir,
}: Props) {
  const [aberta, setAberta] = useState(false);

  const totais = useMemo(() => {
    return grupos
      .flat()
      .filter((item) => !item.partePaga)
      .reduce(
        (acc, item) => {
          const original = Number(item.valorOriginal || item.valor || 0);
          const pago = item.pago
            ? original
            : Number(item.valorPagoAcumulado || 0);
          const saldo = item.pago ? 0 : Number(item.valor || 0);

          acc.original += original;
          acc.pago += pago;
          acc.saldo += saldo;
          return acc;
        },
        { original: 0, pago: 0, saldo: 0 },
      );
  }, [grupos]);

  const limite = Number(subcategoria?.limiteMensal || 0);
  const percentual =
    limite > 0 ? Math.min(100, (totais.original / limite) * 100) : 0;
  const ultrapassado = limite > 0 && totais.original > limite;

  return (
    <div className="border rounded-4 bg-white overflow-hidden">
      <button
        type="button"
        className="btn border-0 text-start w-100 p-0"
        onClick={() => setAberta((valor) => !valor)}
      >
        <div className="p-3 p-lg-4">
          <div className="d-flex flex-column flex-lg-row justify-content-between gap-3">
            <div className="d-flex align-items-start gap-3">
              <div
                className="d-flex align-items-center justify-content-center"
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 13,
                  background: ultrapassado
                    ? "rgba(220,38,38,.10)"
                    : "rgba(37,99,235,.10)",
                  color: ultrapassado ? "#dc2626" : "#2563eb",
                }}
              >
                {ultrapassado ? (
                  <AlertTriangle size={21} />
                ) : (
                  <Layers3 size={21} />
                )}
              </div>

              <div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <h5 className="fw-bold mb-0">
                    {subcategoria?.nome || "Sem subcategoria"}
                  </h5>

                  <span className="badge bg-light text-dark border">
                    {grupos.length} {grupos.length === 1 ? "grupo" : "grupos"}
                  </span>

                  {ultrapassado && (
                    <span className="badge bg-danger">
                      Limite ultrapassado
                    </span>
                  )}
                </div>

                {limite > 0 && (
                  <div className="mt-2" style={{ minWidth: 280 }}>
                    <div className="d-flex justify-content-between small mb-1">
                      <span className="text-secondary">
                        Limite mensal: {moeda(limite)}
                      </span>
                      <strong className={ultrapassado ? "text-danger" : ""}>
                        Utilizado: {moeda(totais.original)}
                      </strong>
                    </div>

                    <div className="progress" style={{ height: 8 }}>
                      <div
                        className={`progress-bar ${
                          ultrapassado ? "bg-danger" : "bg-primary"
                        }`}
                        style={{ width: `${percentual}%` }}
                      />
                    </div>

                    {ultrapassado && (
                      <small className="text-danger fw-semibold">
                        Ultrapassou em {moeda(totais.original - limite)}
                      </small>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="d-flex align-items-center justify-content-end gap-4">
              <div className="text-end">
                <small className="text-secondary d-block">Total</small>
                <strong>{moeda(totais.original)}</strong>
              </div>
              <div className="text-end">
                <small className="text-secondary d-block">Pago</small>
                <strong className="text-success">{moeda(totais.pago)}</strong>
              </div>
              <div className="text-end">
                <small className="text-secondary d-block">Saldo</small>
                <strong className={totais.saldo > 0 ? "text-danger" : "text-success"}>
                  {moeda(totais.saldo)}
                </strong>
              </div>

              {aberta ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </div>
          </div>
        </div>
      </button>

      {aberta && (
        <div className="border-top p-3 bg-light">
          <div className="d-grid gap-3">
            {grupos.map((grupo) => (
              <GrupoLancamentosRetratil
                key={
                  grupo[0]?.lancamentoOrigemId ||
                  grupo[0]?.recorrenciaId ||
                  grupo[0]?.compraId ||
                  grupo[0]?.id
                }
                grupo={grupo}
                pagar={pagar}
                editar={editar}
                estornar={estornar}
                excluir={excluir}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
