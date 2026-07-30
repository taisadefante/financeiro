"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Cartao, Lancamento } from "@/lib/types";
import { moeda } from "@/lib/utils";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  CalendarDays,
  CircleDollarSign,
  Clock3,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

const MESES = [
  { numero: 1, nome: "jan" },
  { numero: 2, nome: "fev" },
  { numero: 3, nome: "mar" },
  { numero: 4, nome: "abr" },
  { numero: 5, nome: "mai" },
  { numero: 6, nome: "jun" },
  { numero: 7, nome: "jul" },
  { numero: 8, nome: "ago" },
  { numero: 9, nome: "set" },
  { numero: 10, nome: "out" },
  { numero: 11, nome: "nov" },
  { numero: 12, nome: "dez" },
];

type LancamentoRelatorio = Lancamento & {
  mes?: string;
  competencia?: string;
  competenciaFatura?: string;
  faturaMes?: string;

  categoriaNome?: string;
  descricao?: string;

  valor?: number;
  valorOriginal?: number;
  valorPagoAcumulado?: number;

  tipo?: string;
  data?: string;
  status?: string;
  pago?: boolean;
  pagamentoParcial?: boolean;
  partePaga?: boolean;

  cartaoId?: string;
  cartaoNome?: string;
  cartao?: {
    id?: string;
    nome?: string;
  };
};

type ValorControle = {
  total: number;
  pago: number;
  aberto: number;
};

type LinhaControle = {
  nome: string;
  valores: ValorControle[];
  total: ValorControle;
};

function controleVazio(): ValorControle {
  return {
    total: 0,
    pago: 0,
    aberto: 0,
  };
}

function criarMesesVazios() {
  return Array.from(
    { length: 12 },
    () => controleVazio(),
  );
}

function somarControle(
  destino: ValorControle,
  origem: ValorControle,
) {
  destino.total += origem.total;
  destino.pago += origem.pago;
  destino.aberto += origem.aberto;
}

function normalizar(
  texto: string | undefined | null,
) {
  return String(texto || "")
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .trim()
    .toLowerCase();
}

function obterCompetencia(
  lancamento: LancamentoRelatorio,
) {
  const campos = [
    lancamento.competenciaFatura,
    lancamento.faturaMes,
    lancamento.competencia,
    lancamento.mes,
  ];

  for (const campo of campos) {
    if (
      typeof campo === "string" &&
      /^\d{4}-\d{2}$/.test(campo)
    ) {
      return campo;
    }
  }

  if (
    typeof lancamento.data ===
      "string" &&
    /^\d{4}-\d{2}-\d{2}/.test(
      lancamento.data,
    )
  ) {
    return lancamento.data.slice(
      0,
      7,
    );
  }

  return "";
}

function ehReceita(
  lancamento: LancamentoRelatorio,
) {
  const tipo = normalizar(
    lancamento.tipo,
  );

  return [
    "receita",
    "entrada",
    "credito",
  ].includes(tipo);
}

function ehPoupanca(
  lancamento: LancamentoRelatorio,
) {
  const tipo = normalizar(
    lancamento.tipo,
  );

  const categoria = normalizar(
    lancamento.categoriaNome,
  );

  return (
    tipo === "poupanca" ||
    categoria.includes("poupanca") ||
    categoria.includes("guardado")
  );
}

function ehLancamentoCartao(
  lancamento: LancamentoRelatorio,
) {
  const tipo = normalizar(
    lancamento.tipo,
  );

  return Boolean(
    lancamento.cartaoId ||
      lancamento.cartao?.id ||
      tipo === "cartao",
  );
}

function estaPago(
  lancamento: LancamentoRelatorio,
) {
  const status = normalizar(
    lancamento.status,
  );

  return Boolean(
    lancamento.pago ||
      status === "pago" ||
      status === "quitado" ||
      status === "recebido",
  );
}

function obterControleLancamento(
  lancamento: LancamentoRelatorio,
): ValorControle {
  const valorAtual = Math.abs(
    Number(lancamento.valor) || 0,
  );

  const pagoAcumulado = Math.abs(
    Number(
      lancamento.valorPagoAcumulado,
    ) || 0,
  );

  const total = Math.abs(
    Number(
      lancamento.valorOriginal ??
        valorAtual + pagoAcumulado,
    ) || 0,
  );

  const pago = estaPago(lancamento)
    ? total
    : Math.min(total, pagoAcumulado);

  const aberto = Math.max(
    0,
    total - pago,
  );

  return {
    total,
    pago,
    aberto,
  };
}

function nomeCategoria(
  lancamento: LancamentoRelatorio,
) {
  return (
    lancamento.categoriaNome?.trim() ||
    "Sem categoria"
  );
}

function nomeCartao(
  lancamento: LancamentoRelatorio,
) {
  return (
    lancamento.cartaoNome?.trim() ||
    lancamento.cartao?.nome?.trim() ||
    "Cartão não identificado"
  );
}

function obterCartaoId(
  lancamento: LancamentoRelatorio,
) {
  return (
    lancamento.cartaoId ||
    lancamento.cartao?.id ||
    ""
  );
}

function deveIgnorarCartao(
  nome: string | undefined | null,
) {
  return normalizar(nome) === "diversos";
}

function transformarMapaEmLinhas(
  mapa: Map<
    string,
    {
      nome: string;
      valores: ValorControle[];
    }
  >,
) {
  return Array.from(mapa.values())
    .map(({ nome, valores }) => {
      const total = valores.reduce(
        (acumulador, valor) => {
          somarControle(
            acumulador,
            valor,
          );

          return acumulador;
        },
        controleVazio(),
      );

      return {
        nome,
        valores,
        total,
      };
    })
    .sort(
      (a, b) =>
        b.total.total -
          a.total.total ||
        a.nome.localeCompare(b.nome),
    );
}

function agruparPorCategoria(
  lancamentos: LancamentoRelatorio[],
  ano: number,
  filtro: (
    item: LancamentoRelatorio,
  ) => boolean,
): LinhaControle[] {
  const mapa = new Map<
    string,
    {
      nome: string;
      valores: ValorControle[];
    }
  >();

  lancamentos.forEach(
    (lancamento) => {
      /*
       * partePaga é um documento auxiliar criado
       * em pagamentos parciais. Não pode entrar
       * novamente no relatório.
       */
      if (lancamento.partePaga) {
        return;
      }

      if (!filtro(lancamento)) {
        return;
      }

      const competencia =
        obterCompetencia(lancamento);

      if (
        !competencia.startsWith(
          `${ano}-`,
        )
      ) {
        return;
      }

      const indiceMes =
        Number(
          competencia.slice(5, 7),
        ) - 1;

      if (
        indiceMes < 0 ||
        indiceMes > 11
      ) {
        return;
      }

      const nome =
        nomeCategoria(lancamento);

      const grupo =
        mapa.get(nome) || {
          nome,
          valores:
            criarMesesVazios(),
        };

      somarControle(
        grupo.valores[indiceMes],
        obterControleLancamento(
          lancamento,
        ),
      );

      mapa.set(nome, grupo);
    },
  );

  return transformarMapaEmLinhas(
    mapa,
  );
}

function agruparPorCartao(
  lancamentos: LancamentoRelatorio[],
  cartoesCadastrados: Cartao[],
  ano: number,
): LinhaControle[] {
  const cartoesValidos = new Map(
    cartoesCadastrados
      .filter(
        (cartao) =>
          !deveIgnorarCartao(
            cartao.nome,
          ),
      )
      .map((cartao) => [
        cartao.id,
        cartao,
      ]),
  );

  const mapa = new Map<
    string,
    {
      nome: string;
      valores: ValorControle[];
    }
  >();

  lancamentos.forEach(
    (lancamento) => {
      if (
        lancamento.partePaga ||
        ehReceita(lancamento) ||
        !ehLancamentoCartao(
          lancamento,
        )
      ) {
        return;
      }

      const cartaoId =
        obterCartaoId(lancamento);

      const cartao =
        cartoesValidos.get(cartaoId);

      if (!cartao) {
        return;
      }

      const nomeDoLancamento =
        nomeCartao(lancamento);

      if (
        deveIgnorarCartao(
          cartao.nome,
        ) ||
        deveIgnorarCartao(
          nomeDoLancamento,
        )
      ) {
        return;
      }

      const competencia =
        obterCompetencia(lancamento);

      if (
        !competencia.startsWith(
          `${ano}-`,
        )
      ) {
        return;
      }

      const indiceMes =
        Number(
          competencia.slice(5, 7),
        ) - 1;

      if (
        indiceMes < 0 ||
        indiceMes > 11
      ) {
        return;
      }

      const grupo =
        mapa.get(cartaoId) || {
          nome:
            cartao.nome?.trim() ||
            nomeDoLancamento,
          valores:
            criarMesesVazios(),
        };

      somarControle(
        grupo.valores[indiceMes],
        obterControleLancamento(
          lancamento,
        ),
      );

      mapa.set(cartaoId, grupo);
    },
  );

  return transformarMapaEmLinhas(
    mapa,
  );
}

function somarLinhas(
  linhas: LinhaControle[],
) {
  const meses =
    criarMesesVazios();

  linhas.forEach((linha) => {
    linha.valores.forEach(
      (valor, indice) => {
        somarControle(
          meses[indice],
          valor,
        );
      },
    );
  });

  const total = meses.reduce(
    (acumulador, valor) => {
      somarControle(
        acumulador,
        valor,
      );

      return acumulador;
    },
    controleVazio(),
  );

  return {
    meses,
    total,
  };
}

function somarControles(
  primeiro: {
    meses: ValorControle[];
    total: ValorControle;
  },
  segundo: {
    meses: ValorControle[];
    total: ValorControle;
  },
) {
  const meses =
    criarMesesVazios();

  meses.forEach(
    (_, indice) => {
      somarControle(
        meses[indice],
        primeiro.meses[indice],
      );

      somarControle(
        meses[indice],
        segundo.meses[indice],
      );
    },
  );

  const total =
    controleVazio();

  somarControle(
    total,
    primeiro.total,
  );

  somarControle(
    total,
    segundo.total,
  );

  return {
    meses,
    total,
  };
}

export default function Relatorios() {
  const { user } = useAuth();

  const anoAtual =
    new Date().getFullYear();

  const [ano, setAno] =
    useState(anoAtual);

  const [lista, setLista] =
    useState<LancamentoRelatorio[]>(
      [],
    );

  const [cartoes, setCartoes] =
    useState<Cartao[]>([]);

  const [
    carregandoLancamentos,
    setCarregandoLancamentos,
  ] = useState(true);

  const [
    carregandoCartoes,
    setCarregandoCartoes,
  ] = useState(true);

  const carregando =
    carregandoLancamentos ||
    carregandoCartoes;

  useEffect(() => {
    if (!user) {
      setLista([]);
      setCartoes([]);
      setCarregandoLancamentos(
        false,
      );
      setCarregandoCartoes(false);
      return;
    }

    const filtroUsuario = where(
      "userId",
      "==",
      user.uid,
    );

    setCarregandoLancamentos(true);
    setCarregandoCartoes(true);

    const cancelarLancamentos =
      onSnapshot(
        query(
          collection(
            db,
            "lancamentos",
          ),
          filtroUsuario,
        ),
        (snapshot) => {
          setLista(
            snapshot.docs.map(
              (documento) =>
                ({
                  id: documento.id,
                  ...documento.data(),
                }) as LancamentoRelatorio,
            ),
          );

          setCarregandoLancamentos(
            false,
          );
        },
        (erro) => {
          console.error(
            "Erro ao carregar lançamentos:",
            erro,
          );

          setLista([]);

          setCarregandoLancamentos(
            false,
          );
        },
      );

    const cancelarCartoes =
      onSnapshot(
        query(
          collection(db, "cartoes"),
          filtroUsuario,
        ),
        (snapshot) => {
          setCartoes(
            snapshot.docs.map(
              (documento) =>
                ({
                  id: documento.id,
                  ...documento.data(),
                }) as Cartao,
            ),
          );

          setCarregandoCartoes(false);
        },
        (erro) => {
          console.error(
            "Erro ao carregar cartões:",
            erro,
          );

          setCartoes([]);
          setCarregandoCartoes(false);
        },
      );

    return () => {
      cancelarLancamentos();
      cancelarCartoes();
    };
  }, [user]);

  const anosDisponiveis =
    useMemo(() => {
      const anos = new Set<number>([
        anoAtual,
      ]);

      lista.forEach(
        (lancamento) => {
          const competencia =
            obterCompetencia(
              lancamento,
            );

          const anoLancamento =
            Number(
              competencia.slice(0, 4),
            );

          if (
            Number.isInteger(
              anoLancamento,
            ) &&
            anoLancamento > 2000
          ) {
            anos.add(anoLancamento);
          }
        },
      );

      return Array.from(anos).sort(
        (a, b) => b - a,
      );
    }, [lista, anoAtual]);

  const despesasPorCategoria =
    useMemo(
      () =>
        agruparPorCategoria(
          lista,
          ano,
          (item) =>
            !ehReceita(item) &&
            !ehPoupanca(item) &&
            !ehLancamentoCartao(
              item,
            ),
        ),
      [lista, ano],
    );

  const cartoesPorNome = useMemo(
    () =>
      agruparPorCartao(
        lista,
        cartoes,
        ano,
      ),
    [lista, cartoes, ano],
  );

  const receitasPorCategoria =
    useMemo(
      () =>
        agruparPorCategoria(
          lista,
          ano,
          (item) =>
            ehReceita(item),
        ),
      [lista, ano],
    );

  const poupancaPorCategoria =
    useMemo(
      () =>
        agruparPorCategoria(
          lista,
          ano,
          (item) =>
            ehPoupanca(item),
        ),
      [lista, ano],
    );

  const totais = useMemo(() => {
    const despesas =
      somarLinhas(
        despesasPorCategoria,
      );

    const cartoes =
      somarLinhas(cartoesPorNome);

    const despesasGerais =
      somarControles(
        despesas,
        cartoes,
      );

    const receitas =
      somarLinhas(
        receitasPorCategoria,
      );

    const poupanca =
      somarLinhas(
        poupancaPorCategoria,
      );

    /*
     * Saldo realizado:
     * somente o que efetivamente foi recebido
     * menos o que efetivamente foi pago.
     */
    const saldoRealizadoMes =
      receitas.meses.map(
        (receita, indice) =>
          receita.pago -
          despesasGerais.meses[
            indice
          ].pago -
          poupanca.meses[indice]
            .pago,
      );

    /*
     * Saldo previsto:
     * todos os valores cadastrados,
     * mesmo ainda em aberto.
     */
    const saldoPrevistoMes =
      receitas.meses.map(
        (receita, indice) =>
          receita.total -
          despesasGerais.meses[
            indice
          ].total -
          poupanca.meses[indice]
            .total,
      );

    return {
      despesas,
      cartoes,
      despesasGerais,
      receitas,
      poupanca,

      saldoRealizadoMes,
      saldoPrevistoMes,

      saldoRealizadoAnual:
        saldoRealizadoMes.reduce(
          (soma, valor) =>
            soma + valor,
          0,
        ),

      saldoPrevistoAnual:
        saldoPrevistoMes.reduce(
          (soma, valor) =>
            soma + valor,
          0,
        ),
    };
  }, [
    despesasPorCategoria,
    cartoesPorNome,
    receitasPorCategoria,
    poupancaPorCategoria,
  ]);

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">
              Relatório anual inteligente
            </h1>

            <p className="text-secondary mb-0">
              Controle total, pago/recebido
              e saldo em aberto em uma única
              visualização.
            </p>
          </div>

          <div style={{ minWidth: 190 }}>
            <label className="form-label fw-semibold mb-1">
              Selecionar ano
            </label>

            <select
              className="form-select"
              value={ano}
              onChange={(evento) =>
                setAno(
                  Number(
                    evento.target.value,
                  ),
                )
              }
            >
              {anosDisponiveis.map(
                (item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <ResumoControle
            titulo="Receitas"
            controle={
              totais.receitas.total
            }
            rotuloPago="Recebido"
            rotuloAberto="A receber"
            icone={
              <TrendingUp size={22} />
            }
            classe="resumo-receitas"
          />

          <ResumoControle
            titulo="Despesas + cartões"
            controle={
              totais.despesasGerais
                .total
            }
            rotuloPago="Pago"
            rotuloAberto="A pagar"
            icone={
              <TrendingDown
                size={22}
              />
            }
            classe="resumo-despesas"
          />

          <ResumoControle
            titulo="Valores guardados"
            controle={
              totais.poupanca.total
            }
            rotuloPago="Guardado"
            rotuloAberto="Pendente"
            icone={
              <Wallet size={22} />
            }
            classe="resumo-poupanca"
          />

          <ResumoSaldo
            titulo="Saldo realizado"
            valor={
              totais.saldoRealizadoAnual
            }
            descricao="Recebido menos pago"
            icone={
              <CircleDollarSign
                size={22}
              />
            }
          />

          <ResumoSaldo
            titulo="Saldo previsto"
            valor={
              totais.saldoPrevistoAnual
            }
            descricao="Total previsto do ano"
            icone={
              <CalendarDays size={22} />
            }
          />
        </div>

        <div className="alert alert-light border shadow-sm rounded-4 mb-4">
          <div className="d-flex flex-wrap gap-4 small">
            <span>
              <strong>Total:</strong>{" "}
              valor integral cadastrado.
            </span>

            <span className="text-success">
              <strong>Pago/Recebido:</strong>{" "}
              valor efetivamente movimentado.
            </span>

            <span className="text-warning-emphasis">
              <strong>Em aberto:</strong>{" "}
              valor que ainda falta pagar ou
              receber.
            </span>
          </div>
        </div>

        <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
          <div className="card-body p-0">
            {carregando ? (
              <div className="text-center py-5 text-secondary">
                Carregando relatório...
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered align-middle mb-0 relatorio-table">
                  <thead>
                    <tr>
                      <th className="coluna-categoria">
                        Categorias
                      </th>

                      {MESES.map(
                        (mesItem) => (
                          <th
                            key={
                              mesItem.numero
                            }
                            className="text-center coluna-mes"
                          >
                            {mesItem.nome}/
                            {String(
                              ano,
                            ).slice(-2)}
                          </th>
                        ),
                      )}

                      <th className="text-center coluna-total">
                        Total anual
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    <LinhaTitulo
                      titulo="DESPESAS"
                      classe="linha-titulo-despesas"
                    />

                    {despesasPorCategoria.length >
                    0 ? (
                      despesasPorCategoria.map(
                        (linha) => (
                          <LinhaControle
                            key={`despesa-${linha.nome}`}
                            linha={linha}
                            classe="linha-valores-despesas"
                            rotuloPago="Pago"
                            rotuloAberto="A pagar"
                          />
                        ),
                      )
                    ) : (
                      <LinhaVazia
                        texto="Nenhuma despesa encontrada neste ano."
                        classe="linha-valores-despesas"
                      />
                    )}

                    <LinhaTotalControle
                      titulo="SUBTOTAL DE DESPESAS"
                      controle={
                        totais.despesas
                      }
                      classe="linha-subtotal-despesas"
                      rotuloPago="Pago"
                      rotuloAberto="A pagar"
                    />

                    <LinhaEspaco />

                    <LinhaTitulo
                      titulo="CARTÕES"
                      classe="linha-titulo-cartoes"
                    />

                    {cartoesPorNome.length >
                    0 ? (
                      cartoesPorNome.map(
                        (linha) => (
                          <LinhaControle
                            key={`cartao-${linha.nome}`}
                            linha={linha}
                            classe="linha-valores-cartoes"
                            rotuloPago="Pago"
                            rotuloAberto="A pagar"
                          />
                        ),
                      )
                    ) : (
                      <LinhaVazia
                        texto="Nenhum lançamento de cartão válido encontrado neste ano. O cartão Diversos não entra no relatório."
                        classe="linha-valores-cartoes"
                      />
                    )}

                    <LinhaTotalControle
                      titulo="TOTAL DOS CARTÕES"
                      controle={
                        totais.cartoes
                      }
                      classe="linha-total-cartoes"
                      rotuloPago="Pago"
                      rotuloAberto="A pagar"
                    />

                    <LinhaTotalControle
                      titulo="TOTAL DE DESPESAS"
                      controle={
                        totais.despesasGerais
                      }
                      classe="linha-total-despesas"
                      rotuloPago="Pago"
                      rotuloAberto="A pagar"
                    />

                    <LinhaEspaco />

                    <LinhaTitulo
                      titulo="RECEITAS"
                      classe="linha-titulo-receitas"
                    />

                    {receitasPorCategoria.length >
                    0 ? (
                      receitasPorCategoria.map(
                        (linha) => (
                          <LinhaControle
                            key={`receita-${linha.nome}`}
                            linha={linha}
                            classe="linha-valores-receitas"
                            rotuloPago="Recebido"
                            rotuloAberto="A receber"
                          />
                        ),
                      )
                    ) : (
                      <LinhaVazia
                        texto="Nenhuma receita encontrada neste ano."
                        classe="linha-valores-receitas"
                      />
                    )}

                    <LinhaTotalControle
                      titulo="TOTAL DE RECEITAS"
                      controle={
                        totais.receitas
                      }
                      classe="linha-total-receitas"
                      rotuloPago="Recebido"
                      rotuloAberto="A receber"
                    />

                    {poupancaPorCategoria.length >
                      0 && (
                      <>
                        <LinhaEspaco />

                        <LinhaTitulo
                          titulo="VALORES GUARDADOS"
                          classe="linha-titulo-poupanca"
                        />

                        {poupancaPorCategoria.map(
                          (linha) => (
                            <LinhaControle
                              key={`poupanca-${linha.nome}`}
                              linha={linha}
                              classe="linha-valores-poupanca"
                              rotuloPago="Guardado"
                              rotuloAberto="Pendente"
                            />
                          ),
                        )}

                        <LinhaTotalControle
                          titulo="TOTAL GUARDADO"
                          controle={
                            totais.poupanca
                          }
                          classe="linha-total-poupanca"
                          rotuloPago="Guardado"
                          rotuloAberto="Pendente"
                        />
                      </>
                    )}

                    <LinhaEspaco />

                    <LinhaSaldo
                      titulo="SALDO REALIZADO"
                      valores={
                        totais.saldoRealizadoMes
                      }
                      total={
                        totais.saldoRealizadoAnual
                      }
                      descricao="Recebido - pago"
                    />

                    <LinhaSaldo
                      titulo="SALDO PREVISTO"
                      valores={
                        totais.saldoPrevistoMes
                      }
                      total={
                        totais.saldoPrevistoAnual
                      }
                      descricao="Total previsto"
                    />
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <style jsx global>{`
        .relatorio-table {
          min-width: 2000px;
          font-size: 0.84rem;
        }

        .relatorio-table th,
        .relatorio-table td {
          padding: 0.65rem 0.55rem;
          white-space: nowrap;
          vertical-align: middle;
        }

        .relatorio-table thead th {
          position: sticky;
          top: 0;
          z-index: 3;
          background: #fff200;
          color: #111827;
          font-weight: 900;
        }

        .coluna-categoria {
          min-width: 230px;
          position: sticky;
          left: 0;
          z-index: 4 !important;
        }

        .coluna-mes {
          min-width: 135px;
        }

        .coluna-total {
          min-width: 155px;
        }

        .relatorio-table tbody
          td:first-child {
          position: sticky;
          left: 0;
          z-index: 2;
          font-weight: 700;
        }

        .linha-titulo td {
          padding-top: 0.9rem;
          padding-bottom: 0.9rem;
          font-weight: 900 !important;
          letter-spacing: 0.04em;
        }

        .linha-titulo-despesas td {
          background: #dc2626 !important;
          color: #fff !important;
        }

        .linha-valores-despesas td {
          background: #fef2f2 !important;
          color: #7f1d1d;
        }

        .linha-valores-despesas
          td:first-child {
          background: #fef2f2 !important;
          border-left: 5px solid #dc2626;
        }

        .linha-subtotal-despesas td {
          background: #fecaca !important;
          color: #7f1d1d;
          font-weight: 800;
        }

        .linha-subtotal-despesas
          td:first-child {
          background: #fecaca !important;
          border-left: 5px solid #dc2626;
        }

        .linha-titulo-cartoes td {
          background: #d97706 !important;
          color: #fff !important;
        }

        .linha-valores-cartoes td {
          background: #fffbeb !important;
          color: #78350f;
        }

        .linha-valores-cartoes
          td:first-child {
          background: #fffbeb !important;
          border-left: 5px solid #f59e0b;
        }

        .linha-total-cartoes td {
          background: #fde68a !important;
          color: #78350f;
          font-weight: 800;
        }

        .linha-total-cartoes
          td:first-child {
          background: #fde68a !important;
          border-left: 5px solid #d97706;
        }

        .linha-total-despesas td {
          background: #b91c1c !important;
          color: #fff !important;
          font-weight: 900;
        }

        .linha-total-despesas
          td:first-child {
          background: #b91c1c !important;
          border-left: 5px solid #7f1d1d;
        }

        .linha-titulo-receitas td {
          background: #16a34a !important;
          color: #fff !important;
        }

        .linha-valores-receitas td {
          background: #f0fdf4 !important;
          color: #14532d;
        }

        .linha-valores-receitas
          td:first-child {
          background: #f0fdf4 !important;
          border-left: 5px solid #16a34a;
        }

        .linha-total-receitas td {
          background: #15803d !important;
          color: #fff !important;
          font-weight: 900;
        }

        .linha-total-receitas
          td:first-child {
          background: #15803d !important;
          border-left: 5px solid #14532d;
        }

        .linha-titulo-poupanca td {
          background: #2563eb !important;
          color: #fff !important;
        }

        .linha-valores-poupanca td {
          background: #eff6ff !important;
          color: #1e3a8a;
        }

        .linha-valores-poupanca
          td:first-child {
          background: #eff6ff !important;
          border-left: 5px solid #2563eb;
        }

        .linha-total-poupanca td {
          background: #1d4ed8 !important;
          color: #fff !important;
          font-weight: 900;
        }

        .linha-total-poupanca
          td:first-child {
          background: #1d4ed8 !important;
          border-left: 5px solid #1e3a8a;
        }

        .controle-celula {
          display: grid;
          gap: 3px;
          min-width: 120px;
        }

        .controle-linha {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          line-height: 1.15;
        }

        .controle-rotulo {
          font-size: 0.68rem;
          opacity: 0.75;
        }

        .controle-valor {
          font-weight: 800;
        }

        .controle-pago {
          color: #15803d;
        }

        .controle-aberto {
          color: #b45309;
        }

        .linha-total-despesas
          .controle-pago,
        .linha-total-despesas
          .controle-aberto,
        .linha-total-receitas
          .controle-pago,
        .linha-total-receitas
          .controle-aberto,
        .linha-total-poupanca
          .controle-pago,
        .linha-total-poupanca
          .controle-aberto {
          color: inherit;
        }

        .linha-saldo td {
          padding-top: 0.85rem;
          padding-bottom: 0.85rem;
          font-weight: 900;
        }

        .linha-saldo td:first-child {
          background: #111827 !important;
          color: #fff;
        }

        .saldo-positivo {
          background: #16a34a !important;
          color: #fff !important;
        }

        .saldo-negativo {
          background: #ef4444 !important;
          color: #111827 !important;
        }

        .linha-espaco td {
          height: 18px;
          padding: 0 !important;
          background: #f8fafc !important;
        }

        .resumo-receitas {
          border-top: 4px solid #16a34a;
        }

        .resumo-despesas {
          border-top: 4px solid #dc2626;
        }

        .resumo-poupanca {
          border-top: 4px solid #2563eb;
        }

        @media (max-width: 768px) {
          .relatorio-table {
            font-size: 0.78rem;
          }
        }
      `}</style>
    </LayoutApp>
  );
}

function ResumoControle({
  titulo,
  controle,
  rotuloPago,
  rotuloAberto,
  icone,
  classe,
}: {
  titulo: string;
  controle: ValorControle;
  rotuloPago: string;
  rotuloAberto: string;
  icone: React.ReactNode;
  classe: string;
}) {
  return (
    <div className="col-12 col-md-6 col-xl">
      <div
        className={`card border-0 shadow-sm rounded-4 h-100 ${classe}`}
      >
        <div className="card-body p-4">
          <div className="d-flex align-items-center gap-2 mb-3">
            {icone}
            <strong>{titulo}</strong>
          </div>

          <div className="mb-3">
            <small className="text-secondary d-block">
              Total
            </small>

            <h4 className="fw-bold mb-0">
              {moeda(controle.total)}
            </h4>
          </div>

          <div className="d-flex justify-content-between gap-3">
            <div>
              <small className="text-secondary d-block">
                {rotuloPago}
              </small>

              <strong className="text-success">
                {moeda(controle.pago)}
              </strong>
            </div>

            <div className="text-end">
              <small className="text-secondary d-block">
                {rotuloAberto}
              </small>

              <strong className="text-warning-emphasis">
                {moeda(controle.aberto)}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResumoSaldo({
  titulo,
  valor,
  descricao,
  icone,
}: {
  titulo: string;
  valor: number;
  descricao: string;
  icone: React.ReactNode;
}) {
  return (
    <div className="col-12 col-md-6 col-xl">
      <div className="card border-0 shadow-sm rounded-4 h-100">
        <div className="card-body p-4">
          <div className="d-flex align-items-center gap-2 mb-2">
            {icone}
            <strong>{titulo}</strong>
          </div>

          <h4
            className={`fw-bold mb-1 ${
              valor >= 0
                ? "text-success"
                : "text-danger"
            }`}
          >
            {moeda(valor)}
          </h4>

          <small className="text-secondary">
            {descricao}
          </small>
        </div>
      </div>
    </div>
  );
}

function LinhaTitulo({
  titulo,
  classe,
}: {
  titulo: string;
  classe: string;
}) {
  return (
    <tr
      className={`linha-titulo ${classe}`}
    >
      <td colSpan={14}>
        {titulo}
      </td>
    </tr>
  );
}

function CelulaControle({
  valor,
  rotuloPago,
  rotuloAberto,
}: {
  valor: ValorControle;
  rotuloPago: string;
  rotuloAberto: string;
}) {
  if (
    valor.total <= 0 &&
    valor.pago <= 0 &&
    valor.aberto <= 0
  ) {
    return (
      <span className="text-secondary">
        —
      </span>
    );
  }

  return (
    <div className="controle-celula">
      <div className="controle-linha">
        <span className="controle-rotulo">
          Total
        </span>

        <span className="controle-valor">
          {moeda(valor.total)}
        </span>
      </div>

      <div className="controle-linha controle-pago">
        <span className="controle-rotulo">
          {rotuloPago}
        </span>

        <span className="controle-valor">
          {moeda(valor.pago)}
        </span>
      </div>

      <div className="controle-linha controle-aberto">
        <span className="controle-rotulo">
          {rotuloAberto}
        </span>

        <span className="controle-valor">
          {moeda(valor.aberto)}
        </span>
      </div>
    </div>
  );
}

function LinhaControle({
  linha,
  classe,
  rotuloPago,
  rotuloAberto,
}: {
  linha: LinhaControle;
  classe: string;
  rotuloPago: string;
  rotuloAberto: string;
}) {
  return (
    <tr className={classe}>
      <td>{linha.nome}</td>

      {linha.valores.map(
        (valor, indice) => (
          <td
            key={`${linha.nome}-${indice}`}
          >
            <CelulaControle
              valor={valor}
              rotuloPago={
                rotuloPago
              }
              rotuloAberto={
                rotuloAberto
              }
            />
          </td>
        ),
      )}

      <td>
        <CelulaControle
          valor={linha.total}
          rotuloPago={rotuloPago}
          rotuloAberto={
            rotuloAberto
          }
        />
      </td>
    </tr>
  );
}

function LinhaTotalControle({
  titulo,
  controle,
  classe,
  rotuloPago,
  rotuloAberto,
}: {
  titulo: string;
  controle: {
    meses: ValorControle[];
    total: ValorControle;
  };
  classe: string;
  rotuloPago: string;
  rotuloAberto: string;
}) {
  return (
    <tr className={classe}>
      <td>{titulo}</td>

      {controle.meses.map(
        (valor, indice) => (
          <td
            key={`${titulo}-${indice}`}
          >
            <CelulaControle
              valor={valor}
              rotuloPago={
                rotuloPago
              }
              rotuloAberto={
                rotuloAberto
              }
            />
          </td>
        ),
      )}

      <td>
        <CelulaControle
          valor={controle.total}
          rotuloPago={rotuloPago}
          rotuloAberto={
            rotuloAberto
          }
        />
      </td>
    </tr>
  );
}

function LinhaSaldo({
  titulo,
  valores,
  total,
  descricao,
}: {
  titulo: string;
  valores: number[];
  total: number;
  descricao: string;
}) {
  return (
    <tr className="linha-saldo">
      <td>
        <span className="d-block">
          {titulo}
        </span>

        <small
          style={{
            color:
              "rgba(255,255,255,.7)",
          }}
        >
          {descricao}
        </small>
      </td>

      {valores.map(
        (valor, indice) => (
          <td
            key={`${titulo}-${indice}`}
            className={
              valor >= 0
                ? "saldo-positivo"
                : "saldo-negativo"
            }
          >
            {moeda(valor)}
          </td>
        ),
      )}

      <td
        className={
          total >= 0
            ? "saldo-positivo"
            : "saldo-negativo"
        }
      >
        {moeda(total)}
      </td>
    </tr>
  );
}

function LinhaVazia({
  texto,
  classe,
}: {
  texto: string;
  classe: string;
}) {
  return (
    <tr className={classe}>
      <td
        colSpan={14}
        className="text-center text-secondary py-4"
      >
        {texto}
      </td>
    </tr>
  );
}

function LinhaEspaco() {
  return (
    <tr className="linha-espaco">
      <td colSpan={14} />
    </tr>
  );
}