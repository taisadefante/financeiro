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
  FolderOpen,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  useMemo,
  useState,
} from "react";

type Props = {
  categoriaId: string;
  categoriaNome: string;
  lancamentos: LancamentoDetalhado[];
  pagar: (
    item: LancamentoDetalhado,
  ) => void;
  editar: (
    item: LancamentoDetalhado,
  ) => void;
  estornar: (
    item: LancamentoDetalhado,
  ) => void;
  excluir: (
    item: LancamentoDetalhado,
  ) => void;
};

function formatarData(
  data?: string | null,
) {
  if (!data) {
    return "Não informada";
  }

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
  const saldoAtual = Number(
    item.valor || 0,
  );

  const pagoAcumulado = Number(
    item.valorPagoAcumulado || 0,
  );

  const original = Number(
    item.valorOriginal ||
      saldoAtual + pagoAcumulado,
  );

  if (item.pago) {
    return {
      original,
      pago: original,
      saldo: 0,
    };
  }

  return {
    original,
    pago: pagoAcumulado,
    saldo: saldoAtual,
  };
}

function obterStatus(
  item: LancamentoDetalhado,
) {
  if (item.pago) {
    return {
      texto: "Pago",
      classe: "bg-success",
    };
  }

  if (
    item.pagamentoParcial ||
    Number(
      item.valorPagoAcumulado || 0,
    ) > 0
  ) {
    return {
      texto: "Parcial",
      classe:
        "bg-info text-dark",
    };
  }

  return {
    texto: "Em aberto",
    classe:
      "bg-warning text-dark",
  };
}

function nomeExibicao(
  item: LancamentoDetalhado,
) {
  return (
    item.descricaoBase ||
    item.descricao.replace(
      /\s+\(\d+\/\d+\)\s*$/,
      "",
    )
  );
}

export default function CategoriaLancamentosRetratil({
  categoriaId,
  categoriaNome,
  lancamentos,
  pagar,
  editar,
  estornar,
  excluir,
}: Props) {
  const [aberta, setAberta] =
    useState(false);

  const lancamentosOrdenados =
    useMemo(
      () =>
        [...lancamentos].sort(
          (a, b) => {
            const dataA =
              a.dataVencimento ||
              a.data ||
              "";

            const dataB =
              b.dataVencimento ||
              b.data ||
              "";

            return dataA.localeCompare(
              dataB,
            );
          },
        ),
      [lancamentos],
    );

  const totais = useMemo(() => {
    return lancamentosOrdenados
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
      );
  }, [lancamentosOrdenados]);

  const quantidadeLancamentos =
    lancamentosOrdenados.filter(
      (item) => !item.partePaga,
    ).length;

  const statusCategoria =
    totais.saldo <= 0
      ? {
          texto: "Tudo pago",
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
    <section
      className="card border-0 shadow-sm rounded-4 overflow-hidden"
      data-categoria-id={categoriaId}
    >
      <button
        type="button"
        className="btn border-0 text-start p-0"
        onClick={() =>
          setAberta(
            (anterior) => !anterior,
          )
        }
        aria-expanded={aberta}
      >
        <div className="card-body p-4">
          <div className="d-flex flex-column flex-xl-row justify-content-between align-items-xl-center gap-4">
            <div className="d-flex align-items-start gap-3 flex-grow-1">
              <div
                className="d-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 15,
                  background:
                    "rgba(37,99,235,.10)",
                  color: "#2563eb",
                }}
              >
                <FolderOpen size={23} />
              </div>

              <div className="min-w-0">
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <h4 className="fw-bold mb-0">
                    {categoriaNome}
                  </h4>

                  <span
                    className={`badge ${statusCategoria.classe}`}
                  >
                    {statusCategoria.texto}
                  </span>

                  <span className="badge bg-light text-dark border">
                    {quantidadeLancamentos}{" "}
                    {quantidadeLancamentos ===
                    1
                      ? "lançamento"
                      : "lançamentos"}
                  </span>
                </div>

                <p className="text-secondary mb-0 mt-2">
                  Clique para visualizar
                  todos os lançamentos desta
                  categoria
                </p>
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

              {aberta ? (
                <ChevronUp size={21} />
              ) : (
                <ChevronDown size={21} />
              )}
            </div>
          </div>
        </div>
      </button>

      {aberta && (
        <div
          className="border-top p-3 p-lg-4"
          style={{
            background: "#f8fafc",
          }}
        >
          <div className="d-grid gap-3">
            {lancamentosOrdenados.map(
              (item) => {
                const valores =
                  calcularValores(item);

                const status =
                  obterStatus(item);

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
                  <article
                    key={item.id}
                    className="bg-white border rounded-4 p-3 p-lg-4"
                  >
                    <div className="d-flex flex-column flex-xl-row justify-content-between gap-4">
                      <div className="flex-grow-1">
                        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                          <h5 className="fw-bold mb-0">
                            {nomeExibicao(
                              item,
                            )}
                          </h5>

                          <span
                            className={`badge ${status.classe}`}
                          >
                            {status.texto}
                          </span>

                          {item.recorrenciaId && (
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

                          {item.partePaga && (
                            <span className="badge bg-success">
                              Pagamento parcial
                            </span>
                          )}
                        </div>

                        <div className="row g-3 small">
                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Vencimento
                            </span>

                            <strong>
                              {formatarData(
                                item.dataVencimento ||
                                  item.data,
                              )}
                            </strong>
                          </div>

                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Data do pagamento
                            </span>

                            <strong>
                              {formatarData(
                                item.dataPagamento ||
                                  item.ultimoPagamentoEm,
                              )}
                            </strong>
                          </div>

                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Conta
                            </span>

                            <strong>
                              {item.contaNome ||
                                item.ultimaContaPagamentoNome ||
                                "Não informada"}
                            </strong>
                          </div>

                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Forma de pagamento
                            </span>

                            <strong>
                              {nomeFormaPagamento(
                                item.formaPagamento ||
                                  item.ultimaFormaPagamento,
                              )}
                            </strong>
                          </div>

                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Valor original
                            </span>

                            <strong>
                              {moeda(
                                valores.original,
                              )}
                            </strong>
                          </div>

                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Valor pago
                            </span>

                            <strong className="text-success">
                              {moeda(
                                valores.pago,
                              )}
                            </strong>
                          </div>

                          <div className="col-12 col-sm-6 col-lg-4">
                            <span className="text-secondary d-block">
                              Saldo em aberto
                            </span>

                            <strong
                              className={
                                valores.saldo >
                                0
                                  ? "text-danger"
                                  : "text-success"
                              }
                            >
                              {moeda(
                                valores.saldo,
                              )}
                            </strong>
                          </div>

                          {item.cartaoNome && (
                            <div className="col-12 col-sm-6 col-lg-4">
                              <span className="text-secondary d-block">
                                Cartão
                              </span>

                              <strong>
                                {
                                  item.cartaoNome
                                }
                              </strong>
                            </div>
                          )}

                          {item.observacao && (
                            <div className="col-12">
                              <span className="text-secondary d-block">
                                Observação
                              </span>

                              <span>
                                {
                                  item.observacao
                                }
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="d-flex flex-wrap align-items-start gap-2">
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
                            title="Estornar pagamento"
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
                          <Trash2
                            size={16}
                          />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              },
            )}
          </div>
        </div>
      )}

      <style jsx>{`
        .min-w-0 {
          min-width: 0;
        }
      `}</style>
    </section>
  );
}