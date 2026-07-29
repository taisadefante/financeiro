"use client";

import {
  LancamentoDetalhado,
} from "@/components/lancamentos/ModalLancamento";
import { moeda } from "@/lib/utils";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  useMemo,
  useState,
} from "react";

type Props = {
  grupo: LancamentoDetalhado[];
  pagar: (
    lancamento: LancamentoDetalhado,
  ) => void;
  editar: (
    lancamento: LancamentoDetalhado,
  ) => void;
  estornar: (
    lancamento: LancamentoDetalhado,
  ) => void;
  excluir: (
    lancamento: LancamentoDetalhado,
  ) => void;
};

function formatarData(
  data?: string | null,
) {
  if (!data) return "Não informada";

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(data)
  ) {
    const [ano, mes, dia] =
      data.split("-");

    return `${dia}/${mes}/${ano}`;
  }

  return data;
}

function nomeFormaPagamento(
  forma?: string,
) {
  const nomes: Record<
    string,
    string
  > = {
    conta_corrente:
      "Conta corrente",
    pix: "PIX",
    dinheiro: "Dinheiro",
    boleto: "Boleto",
    cartao: "Cartão",
  };

  return forma
    ? nomes[forma] || forma
    : "Não informada";
}

function calcularValores(
  item: LancamentoDetalhado,
) {
  const saldo = Number(
    item.valor || 0,
  );

  const pagoAcumulado = Number(
    item.valorPagoAcumulado || 0,
  );

  if (item.pago) {
    const original = Number(
      item.valorOriginal ||
        item.valor ||
        0,
    );

    return {
      original,
      pago: original,
      saldo: 0,
    };
  }

  return {
    original: Number(
      item.valorOriginal ||
        saldo + pagoAcumulado,
    ),
    pago: pagoAcumulado,
    saldo,
  };
}

export default function GrupoLancamentosRetratil({
  grupo,
  pagar,
  editar,
  estornar,
  excluir,
}: Props) {
  const [aberto, setAberto] =
    useState(false);

  const ordenados = useMemo(
    () =>
      [...grupo].sort((a, b) => {
        const indiceA = Number(
          a.recorrenciaIndice ||
            a.parcelaAtual ||
            0,
        );

        const indiceB = Number(
          b.recorrenciaIndice ||
            b.parcelaAtual ||
            0,
        );

        if (indiceA !== indiceB) {
          return indiceA - indiceB;
        }

        return String(
          a.dataPagamento ||
            a.data ||
            "",
        ).localeCompare(
          String(
            b.dataPagamento ||
              b.data ||
              "",
          ),
        );
      }),
    [grupo],
  );

  const principal =
    ordenados.find(
      (item) => !item.partePaga,
    ) || ordenados[0];

  const totais = useMemo(
    () =>
      ordenados
        .filter(
          (item) => !item.partePaga,
        )
        .reduce(
          (acumulador, item) => {
            const valores =
              calcularValores(item);

            acumulador.original +=
              valores.original;

            acumulador.pago +=
              valores.pago;

            acumulador.saldo +=
              valores.saldo;

            return acumulador;
          },
          {
            original: 0,
            pago: 0,
            saldo: 0,
          },
        ),
    [ordenados],
  );

  const status =
    totais.saldo <= 0
      ? {
          texto: "Pago",
          classe: "bg-success",
        }
      : totais.pago > 0
        ? {
            texto: "Parcial",
            classe:
              "bg-info text-dark",
          }
        : {
            texto: "Em aberto",
            classe:
              "bg-warning text-dark",
          };

  return (
    <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
      <button
        type="button"
        className="btn text-start p-0 border-0"
        onClick={() =>
          setAberto(
            (anterior) => !anterior,
          )
        }
      >
        <div className="card-body p-4">
          <div className="d-flex flex-column flex-xl-row justify-content-between gap-4">
            <div className="flex-grow-1">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <h5 className="fw-bold mb-0">
                  {principal.descricaoBase ||
                    principal.descricao}
                </h5>

                <span
                  className={`badge ${status.classe}`}
                >
                  {status.texto}
                </span>

                <span className="badge bg-light text-dark border">
                  {ordenados.filter(
                    (item) =>
                      !item.partePaga,
                  ).length}{" "}
                  {ordenados.filter(
                    (item) =>
                      !item.partePaga,
                  ).length === 1
                    ? "lançamento"
                    : "lançamentos"}
                </span>
              </div>

              <div className="text-secondary small mt-2">
                Vencimento inicial:{" "}
                {formatarData(
                  principal.dataVencimento ||
                    principal.data,
                )}
              </div>
            </div>

            <div className="d-flex flex-wrap align-items-center justify-content-xl-end gap-4">
              <div className="text-end">
                <small className="text-secondary d-block">
                  Valor total
                </small>

                <strong>
                  {moeda(
                    totais.original,
                  )}
                </strong>
              </div>

              <div className="text-end">
                <small className="text-secondary d-block">
                  Pago
                </small>

                <strong className="text-success">
                  {moeda(totais.pago)}
                </strong>
              </div>

              <div className="text-end">
                <small className="text-secondary d-block">
                  Saldo
                </small>

                <strong
                  className={
                    totais.saldo > 0
                      ? "text-danger"
                      : "text-success"
                  }
                >
                  {moeda(totais.saldo)}
                </strong>
              </div>

              {aberto ? (
                <ChevronUp size={21} />
              ) : (
                <ChevronDown size={21} />
              )}
            </div>
          </div>
        </div>
      </button>

      {aberto && (
        <div
          className="border-top p-3 p-lg-4"
          style={{
            background: "#f8fafc",
          }}
        >
          <div className="d-grid gap-3">
            {ordenados.map((item) => {
              const valores =
                calcularValores(item);

              const podePagar =
                !item.pago &&
                item.tipo !== "cartao" &&
                !item.partePaga;

              const bloqueiaEdicao =
                item.pago ||
                Boolean(
                  item.pagamentoParcial,
                ) ||
                Number(
                  item.valorPagoAcumulado ||
                    0,
                ) > 0;

              return (
                <div
                  key={item.id}
                  className="bg-white border rounded-4 p-3"
                >
                  <div className="d-flex flex-column flex-xl-row gap-3 justify-content-between">
                    <div className="flex-grow-1">
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                        <strong>
                          {item.descricao}
                        </strong>

                        {item.partePaga && (
                          <span className="badge bg-success">
                            Pagamento parcial
                          </span>
                        )}

                        {Number(
                          item.recorrenciaTotal ||
                            item.totalParcelas ||
                            1,
                        ) > 1 && (
                          <span className="badge bg-secondary">
                            Mês{" "}
                            {Number(
                              item.recorrenciaIndice ||
                                item.parcelaAtual ||
                                1,
                            )}
                            /
                            {Number(
                              item.recorrenciaTotal ||
                                item.totalParcelas ||
                                1,
                            )}
                          </span>
                        )}
                      </div>

                      <div className="row g-2 small">
                        <div className="col-md-4">
                          <span className="text-secondary">
                            Vencimento:{" "}
                          </span>

                          {formatarData(
                            item.dataVencimento ||
                              item.data,
                          )}
                        </div>

                        <div className="col-md-4">
                          <span className="text-secondary">
                            Pagamento:{" "}
                          </span>

                          {formatarData(
                            item.dataPagamento ||
                              item.ultimoPagamentoEm,
                          )}
                        </div>

                        <div className="col-md-4">
                          <span className="text-secondary">
                            Conta:{" "}
                          </span>

                          {item.contaNome ||
                            item.ultimaContaPagamentoNome ||
                            "Não informada"}
                        </div>

                        <div className="col-md-4">
                          <span className="text-secondary">
                            Forma:{" "}
                          </span>

                          {nomeFormaPagamento(
                            item.formaPagamento ||
                              item.ultimaFormaPagamento,
                          )}
                        </div>

                        <div className="col-md-4">
                          <span className="text-secondary">
                            Original:{" "}
                          </span>

                          {moeda(
                            valores.original,
                          )}
                        </div>

                        <div className="col-md-4">
                          <span className="text-secondary">
                            Pago:{" "}
                          </span>

                          {moeda(
                            valores.pago,
                          )}
                        </div>

                        <div className="col-md-4">
                          <span className="text-secondary">
                            Saldo:{" "}
                          </span>

                          {moeda(
                            valores.saldo,
                          )}
                        </div>

                        {item.observacao && (
                          <div className="col-12">
                            <span className="text-secondary">
                              Observação:{" "}
                            </span>

                            {item.observacao}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="d-flex align-items-start gap-2">
                      {podePagar && (
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          onClick={() =>
                            pagar(item)
                          }
                        >
                          <CheckCircle2
                            size={16}
                            className="me-1"
                          />

                          Pagar
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        disabled={
                          bloqueiaEdicao
                        }
                        title={
                          item.recorrenciaId
                            ? "Editar somente este mês"
                            : "Editar lançamento"
                        }
                        onClick={() =>
                          editar(item)
                        }
                      >
                        <Edit3 size={16} />
                      </button>

                      {item.pago && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-warning"
                          onClick={() =>
                            estornar(item)
                          }
                        >
                          <RefreshCw
                            size={16}
                          />
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        title={
                          item.recorrenciaId
                            ? "Excluir somente este mês"
                            : "Excluir lançamento"
                        }
                        onClick={() =>
                          excluir(item)
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
