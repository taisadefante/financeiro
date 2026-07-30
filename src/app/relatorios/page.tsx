"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import { Cartao, Lancamento } from "@/lib/types";
import { moeda } from "@/lib/utils";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, TrendingDown, TrendingUp, Wallet } from "lucide-react";

const MESES = [
  { numero: 1, nome: "jan", completo: "Janeiro" },
  { numero: 2, nome: "fev", completo: "Fevereiro" },
  { numero: 3, nome: "mar", completo: "Março" },
  { numero: 4, nome: "abr", completo: "Abril" },
  { numero: 5, nome: "mai", completo: "Maio" },
  { numero: 6, nome: "jun", completo: "Junho" },
  { numero: 7, nome: "jul", completo: "Julho" },
  { numero: 8, nome: "ago", completo: "Agosto" },
  { numero: 9, nome: "set", completo: "Setembro" },
  { numero: 10, nome: "out", completo: "Outubro" },
  { numero: 11, nome: "nov", completo: "Novembro" },
  { numero: 12, nome: "dez", completo: "Dezembro" },
];

type LancamentoRelatorio = Lancamento & {
  mes?: string;
  competencia?: string;
  competenciaFatura?: string;
  faturaMes?: string;
  categoriaNome?: string;
  descricao?: string;
  valor?: number;
  tipo?: string;
  data?: string;
  status?: string;
  cartaoId?: string;
  cartaoNome?: string;
  cartao?: { id?: string; nome?: string };
};

type LinhaRelatorio = {
  nome: string;
  valores: number[];
  total: number;
};

function normalizar(texto: string | undefined | null) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function obterCompetencia(lancamento: LancamentoRelatorio) {
  const campos = [
    lancamento.competenciaFatura,
    lancamento.faturaMes,
    lancamento.competencia,
    lancamento.mes,
  ];

  for (const campo of campos) {
    if (typeof campo === "string" && /^\d{4}-\d{2}$/.test(campo)) {
      return campo;
    }
  }

  if (typeof lancamento.data === "string" && /^\d{4}-\d{2}-\d{2}/.test(lancamento.data)) {
    return lancamento.data.slice(0, 7);
  }

  return "";
}

function ehReceita(lancamento: LancamentoRelatorio) {
  const tipo = normalizar(lancamento.tipo);
  return ["receita", "entrada", "credito"].includes(tipo);
}

function ehPoupanca(lancamento: LancamentoRelatorio) {
  const tipo = normalizar(lancamento.tipo);
  const categoria = normalizar(lancamento.categoriaNome);
  return tipo === "poupanca" || categoria.includes("poupanca") || categoria.includes("guardado");
}

function nomeCategoria(lancamento: LancamentoRelatorio) {
  return lancamento.categoriaNome?.trim() || "Sem categoria";
}

function ehLancamentoCartao(lancamento: LancamentoRelatorio) {
  const tipo = normalizar(lancamento.tipo);
  return Boolean(lancamento.cartaoId || lancamento.cartao?.id || tipo === "cartao");
}

function nomeCartao(lancamento: LancamentoRelatorio) {
  return (
    lancamento.cartaoNome?.trim() ||
    lancamento.cartao?.nome?.trim() ||
    "Cartão não identificado"
  );
}

function deveIgnorarCartao(nome: string | undefined | null) {
  return normalizar(nome) === "diversos";
}

function obterCartaoId(lancamento: LancamentoRelatorio) {
  return lancamento.cartaoId || lancamento.cartao?.id || "";
}

function agruparPorCartao(
  lancamentos: LancamentoRelatorio[],
  cartoesCadastrados: Cartao[],
  ano: number,
): LinhaRelatorio[] {
  const cartoesValidos = new Map(
    cartoesCadastrados
      .filter((cartao) => !deveIgnorarCartao(cartao.nome))
      .map((cartao) => [cartao.id, cartao]),
  );

  const mapa = new Map<
    string,
    {
      nome: string;
      valores: number[];
    }
  >();

  lancamentos.forEach((lancamento) => {
    if (!ehLancamentoCartao(lancamento) || ehReceita(lancamento)) return;

    const cartaoId = obterCartaoId(lancamento);
    const cartaoCadastrado = cartoesValidos.get(cartaoId);

    // Somente cartões ainda cadastrados entram no relatório.
    // "Diversos", cartões excluídos e registros não identificados ficam de fora.
    if (!cartaoCadastrado) return;

    const nomeDoLancamento = nomeCartao(lancamento);

    if (
      deveIgnorarCartao(nomeDoLancamento) ||
      deveIgnorarCartao(cartaoCadastrado.nome)
    ) {
      return;
    }

    const competencia = obterCompetencia(lancamento);
    if (!competencia.startsWith(`${ano}-`)) return;

    const mes = Number(competencia.slice(5, 7));
    if (mes < 1 || mes > 12) return;

    const grupoAtual = mapa.get(cartaoId) || {
      nome: cartaoCadastrado.nome?.trim() || nomeDoLancamento,
      valores: Array(12).fill(0),
    };

    grupoAtual.valores[mes - 1] += Math.abs(
      Number(lancamento.valor) || 0,
    );

    mapa.set(cartaoId, grupoAtual);
  });

  return Array.from(mapa.values())
    .map(({ nome, valores }) => ({
      nome,
      valores,
      total: valores.reduce((soma, valor) => soma + valor, 0),
    }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}

function agruparPorCategoria(
  lancamentos: LancamentoRelatorio[],
  ano: number,
  filtro: (item: LancamentoRelatorio) => boolean,
): LinhaRelatorio[] {
  const mapa = new Map<string, number[]>();

  lancamentos.forEach((lancamento) => {
    if (!filtro(lancamento)) return;

    const competencia = obterCompetencia(lancamento);
    if (!competencia.startsWith(`${ano}-`)) return;

    const mes = Number(competencia.slice(5, 7));
    if (mes < 1 || mes > 12) return;

    const categoria = nomeCategoria(lancamento);
    const valores = mapa.get(categoria) || Array(12).fill(0);
    valores[mes - 1] += Math.abs(Number(lancamento.valor) || 0);
    mapa.set(categoria, valores);
  });

  return Array.from(mapa.entries())
    .map(([nome, valores]) => ({
      nome,
      valores,
      total: valores.reduce((soma, valor) => soma + valor, 0),
    }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}

export default function Relatorios() {
  const { user } = useAuth();
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [lista, setLista] = useState<LancamentoRelatorio[]>([]);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [carregandoLancamentos, setCarregandoLancamentos] = useState(true);
  const [carregandoCartoes, setCarregandoCartoes] = useState(true);

  const carregando = carregandoLancamentos || carregandoCartoes;

  useEffect(() => {
    if (!user) {
      setLista([]);
      setCartoes([]);
      setCarregandoLancamentos(false);
      setCarregandoCartoes(false);
      return;
    }

    const filtroUsuario = where("userId", "==", user.uid);

    setCarregandoLancamentos(true);
    setCarregandoCartoes(true);

    const cancelarLancamentos = onSnapshot(
      query(collection(db, "lancamentos"), filtroUsuario),
      (snapshot) => {
        setLista(
          snapshot.docs.map(
            (documento) =>
              ({ id: documento.id, ...documento.data() }) as LancamentoRelatorio,
          ),
        );

        setCarregandoLancamentos(false);
      },
      (erro) => {
        console.error("Erro ao carregar lançamentos do relatório:", erro);
        setLista([]);
        setCarregandoLancamentos(false);
      },
    );

    const cancelarCartoes = onSnapshot(
      query(collection(db, "cartoes"), filtroUsuario),
      (snapshot) => {
        setCartoes(
          snapshot.docs.map(
            (documento) =>
              ({ id: documento.id, ...documento.data() }) as Cartao,
          ),
        );

        setCarregandoCartoes(false);
      },
      (erro) => {
        console.error("Erro ao carregar cartões do relatório:", erro);
        setCartoes([]);
        setCarregandoCartoes(false);
      },
    );

    return () => {
      cancelarLancamentos();
      cancelarCartoes();
    };
  }, [user]);

  const anosDisponiveis = useMemo(() => {
    const anos = new Set<number>([anoAtual]);

    lista.forEach((lancamento) => {
      const competencia = obterCompetencia(lancamento);
      const anoLancamento = Number(competencia.slice(0, 4));
      if (Number.isInteger(anoLancamento) && anoLancamento > 2000) {
        anos.add(anoLancamento);
      }
    });

    return Array.from(anos).sort((a, b) => b - a);
  }, [lista, anoAtual]);

  const despesasPorCategoria = useMemo(
    () =>
      agruparPorCategoria(
        lista,
        ano,
        (item) => !ehReceita(item) && !ehPoupanca(item) && !ehLancamentoCartao(item),
      ),
    [lista, ano],
  );

  const cartoesPorNome = useMemo(
    () => agruparPorCartao(lista, cartoes, ano),
    [lista, cartoes, ano],
  );

  const receitasPorCategoria = useMemo(
    () => agruparPorCategoria(lista, ano, (item) => ehReceita(item)),
    [lista, ano],
  );

  const poupancaPorCategoria = useMemo(
    () => agruparPorCategoria(lista, ano, (item) => ehPoupanca(item)),
    [lista, ano],
  );

  const totais = useMemo(() => {
    const despesas = Array(12).fill(0) as number[];
    const cartoes = Array(12).fill(0) as number[];
    const receitas = Array(12).fill(0) as number[];
    const poupanca = Array(12).fill(0) as number[];

    despesasPorCategoria.forEach((linha) =>
      linha.valores.forEach((valor, indice) => {
        despesas[indice] += valor;
      }),
    );

    cartoesPorNome.forEach((linha) =>
      linha.valores.forEach((valor, indice) => {
        cartoes[indice] += valor;
      }),
    );

    receitasPorCategoria.forEach((linha) =>
      linha.valores.forEach((valor, indice) => {
        receitas[indice] += valor;
      }),
    );

    poupancaPorCategoria.forEach((linha) =>
      linha.valores.forEach((valor, indice) => {
        poupanca[indice] += valor;
      }),
    );

    const despesasGerais = despesas.map(
      (valor, indice) => valor + cartoes[indice],
    );

    const saldo = receitas.map(
      (valor, indice) => valor - despesasGerais[indice] - poupanca[indice],
    );

    return {
      despesas,
      cartoes,
      despesasGerais,
      receitas,
      poupanca,
      saldo,
      totalCartoes: cartoes.reduce((soma, valor) => soma + valor, 0),
      totalDespesas: despesasGerais.reduce((soma, valor) => soma + valor, 0),
      totalReceitas: receitas.reduce((soma, valor) => soma + valor, 0),
      totalPoupanca: poupanca.reduce((soma, valor) => soma + valor, 0),
      saldoAnual: saldo.reduce((soma, valor) => soma + valor, 0),
    };
  }, [despesasPorCategoria, cartoesPorNome, receitasPorCategoria, poupancaPorCategoria]);

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Relatório anual</h1>
            <p className="text-secondary mb-0">
              Despesas e receitas organizadas por categoria em cada mês do ano.
            </p>
          </div>

          <div style={{ minWidth: 190 }}>
            <label className="form-label fw-semibold mb-1">Selecionar ano</label>
            <select
              className="form-select"
              value={ano}
              onChange={(evento) => setAno(Number(evento.target.value))}
            >
              {anosDisponiveis.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <ResumoCard
            titulo="Receitas do ano"
            valor={totais.totalReceitas}
            icone={<TrendingUp size={22} />}
            classe="text-success"
          />
          <ResumoCard
            titulo="Despesas do ano"
            valor={totais.totalDespesas}
            icone={<TrendingDown size={22} />}
            classe="text-danger"
          />
          <ResumoCard
            titulo="Guardado no ano"
            valor={totais.totalPoupanca}
            icone={<Wallet size={22} />}
            classe="text-primary"
          />
          <ResumoCard
            titulo="Saldo do ano"
            valor={totais.saldoAnual}
            icone={<CalendarDays size={22} />}
            classe={totais.saldoAnual >= 0 ? "text-success" : "text-danger"}
          />
        </div>

        <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
          <div className="card-body p-0">
            {carregando ? (
              <div className="text-center py-5 text-secondary">Carregando relatório...</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered align-middle mb-0 relatorio-table">
                  <thead>
                    <tr>
                      <th className="coluna-categoria">Categorias</th>
                      {MESES.map((mes) => (
                        <th key={mes.numero} className="text-center coluna-mes">
                          {mes.nome}/{String(ano).slice(-2)}
                        </th>
                      ))}
                      <th className="text-center coluna-total">Total anual</th>
                    </tr>
                  </thead>

                  <tbody>
                    <LinhaTitulo
                      titulo="DESPESAS"
                      classe="linha-titulo-despesas"
                    />

                    {despesasPorCategoria.length > 0 ? (
                      despesasPorCategoria.map((linha) => (
                        <LinhaValores
                          key={`despesa-${linha.nome}`}
                          linha={linha}
                          classe="linha-valores-despesas"
                        />
                      ))
                    ) : (
                      <LinhaVazia
                        texto="Nenhuma despesa encontrada neste ano."
                        classe="linha-valores-despesas"
                      />
                    )}

                    <LinhaTotal
                      titulo="SUBTOTAL DE DESPESAS"
                      valores={totais.despesas}
                      total={totais.despesas.reduce((soma, valor) => soma + valor, 0)}
                      classe="linha-subtotal-despesas"
                    />

                    <LinhaEspaco />
                    <LinhaTitulo
                      titulo="CARTÕES"
                      classe="linha-titulo-cartoes"
                    />

                    {cartoesPorNome.length > 0 ? (
                      cartoesPorNome.map((linha) => (
                        <LinhaValores
                          key={`cartao-${linha.nome}`}
                          linha={linha}
                          classe="linha-valores-cartoes"
                        />
                      ))
                    ) : (
                      <LinhaVazia
                        texto="Nenhum lançamento de cartão válido encontrado neste ano. O cartão Diversos não entra no relatório."
                        classe="linha-valores-cartoes"
                      />
                    )}

                    <LinhaTotal
                      titulo="TOTAL DOS CARTÕES"
                      valores={totais.cartoes}
                      total={totais.totalCartoes}
                      classe="linha-total-cartoes"
                    />

                    <LinhaTotal
                      titulo="TOTAL DE DESPESAS"
                      valores={totais.despesasGerais}
                      total={totais.totalDespesas}
                      classe="linha-total-despesas"
                    />

                    <LinhaEspaco />
                    <LinhaTitulo
                      titulo="RECEITAS / VALORES QUE ENTRARAM"
                      classe="linha-titulo-receitas"
                    />

                    {receitasPorCategoria.length > 0 ? (
                      receitasPorCategoria.map((linha) => (
                        <LinhaValores
                          key={`receita-${linha.nome}`}
                          linha={linha}
                          classe="linha-valores-receitas"
                        />
                      ))
                    ) : (
                      <LinhaVazia
                        texto="Nenhuma receita encontrada neste ano."
                        classe="linha-valores-receitas"
                      />
                    )}

                    <LinhaTotal
                      titulo="TOTAL DE RECEITAS"
                      valores={totais.receitas}
                      total={totais.totalReceitas}
                      classe="linha-total-receitas"
                    />

                    {poupancaPorCategoria.length > 0 && (
                      <>
                        <LinhaEspaco />
                        <LinhaTitulo
                          titulo="VALORES GUARDADOS"
                          classe="linha-titulo-poupanca"
                        />
                        {poupancaPorCategoria.map((linha) => (
                          <LinhaValores
                            key={`poupanca-${linha.nome}`}
                            linha={linha}
                            classe="linha-valores-poupanca"
                          />
                        ))}
                        <LinhaTotal
                          titulo="TOTAL GUARDADO"
                          valores={totais.poupanca}
                          total={totais.totalPoupanca}
                          classe="linha-total-poupanca"
                        />
                      </>
                    )}

                    <LinhaEspaco />
                    <tr className="linha-saldo fw-bold">
                      <td>SALDO DO MÊS</td>
                      {totais.saldo.map((valor, indice) => (
                        <td
                          key={`saldo-${indice}`}
                          className={`text-end ${valor >= 0 ? "saldo-positivo" : "saldo-negativo"}`}
                        >
                          {moeda(valor)}
                        </td>
                      ))}
                      <td
                        className={`text-end ${
                          totais.saldoAnual >= 0 ? "saldo-positivo" : "saldo-negativo"
                        }`}
                      >
                        {moeda(totais.saldoAnual)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <style jsx global>{`
        .relatorio-table {
          min-width: 1500px;
          font-size: 0.9rem;
        }

        .relatorio-table th,
        .relatorio-table td {
          padding: 0.72rem 0.75rem;
          white-space: nowrap;
        }

        .relatorio-table thead th {
          background: #fff200;
          color: #111827;
          font-weight: 800;
          position: sticky;
          top: 0;
          z-index: 3;
        }

        .coluna-categoria {
          min-width: 240px;
          position: sticky;
          left: 0;
          z-index: 4 !important;
        }

        .coluna-mes {
          min-width: 105px;
        }

        .coluna-total {
          min-width: 130px;
        }

        .relatorio-table tbody td:first-child {
          position: sticky;
          left: 0;
          background: #fff;
          z-index: 2;
          font-weight: 600;
        }

        .linha-titulo td {
          padding-top: 0.95rem;
          padding-bottom: 0.95rem;
          font-weight: 900 !important;
          letter-spacing: 0.035em;
          border-top-width: 2px;
          border-bottom-width: 2px;
        }

        .linha-titulo-despesas td {
          background: #dc2626 !important;
          color: #ffffff !important;
          border-color: #b91c1c !important;
        }

        .linha-valores-despesas td {
          background: #fef2f2 !important;
          color: #7f1d1d;
        }

        .linha-valores-despesas:nth-child(even) td {
          background: #fee2e2 !important;
        }

        .linha-valores-despesas td:first-child {
          background: #fef2f2 !important;
          color: #7f1d1d;
          border-left: 5px solid #dc2626;
        }

        .linha-subtotal-despesas td {
          background: #fecaca !important;
          color: #7f1d1d;
          font-weight: 800 !important;
          border-color: #fca5a5 !important;
        }

        .linha-subtotal-despesas td:first-child {
          background: #fecaca !important;
          color: #7f1d1d;
          border-left: 5px solid #dc2626;
        }

        .linha-titulo-cartoes td {
          background: #d97706 !important;
          color: #ffffff !important;
          border-color: #b45309 !important;
        }

        .linha-valores-cartoes td {
          background: #fffbeb !important;
          color: #78350f;
        }

        .linha-valores-cartoes:nth-child(even) td {
          background: #fef3c7 !important;
        }

        .linha-valores-cartoes td:first-child {
          background: #fffbeb !important;
          color: #78350f;
          border-left: 5px solid #f59e0b;
        }

        .linha-total-cartoes td {
          background: #fde68a !important;
          color: #78350f;
          font-weight: 800 !important;
          border-color: #fcd34d !important;
        }

        .linha-total-cartoes td:first-child {
          background: #fde68a !important;
          color: #78350f;
          border-left: 5px solid #d97706;
        }

        .linha-total-despesas td {
          background: #b91c1c !important;
          color: #ffffff !important;
          font-weight: 900 !important;
          border-color: #991b1b !important;
        }

        .linha-total-despesas td:first-child {
          background: #b91c1c !important;
          color: #ffffff !important;
          border-left: 5px solid #7f1d1d;
        }

        .linha-titulo-receitas td {
          background: #16a34a !important;
          color: #ffffff !important;
          border-color: #15803d !important;
        }

        .linha-valores-receitas td {
          background: #f0fdf4 !important;
          color: #14532d;
        }

        .linha-valores-receitas:nth-child(even) td {
          background: #dcfce7 !important;
        }

        .linha-valores-receitas td:first-child {
          background: #f0fdf4 !important;
          color: #14532d;
          border-left: 5px solid #16a34a;
        }

        .linha-total-receitas td {
          background: #15803d !important;
          color: #ffffff !important;
          font-weight: 900 !important;
          border-color: #166534 !important;
        }

        .linha-total-receitas td:first-child {
          background: #15803d !important;
          color: #ffffff !important;
          border-left: 5px solid #14532d;
        }

        .linha-titulo-poupanca td {
          background: #2563eb !important;
          color: #ffffff !important;
          border-color: #1d4ed8 !important;
        }

        .linha-valores-poupanca td {
          background: #eff6ff !important;
          color: #1e3a8a;
        }

        .linha-valores-poupanca:nth-child(even) td {
          background: #dbeafe !important;
        }

        .linha-valores-poupanca td:first-child {
          background: #eff6ff !important;
          color: #1e3a8a;
          border-left: 5px solid #2563eb;
        }

        .linha-total-poupanca td {
          background: #1d4ed8 !important;
          color: #ffffff !important;
          font-weight: 900 !important;
          border-color: #1e40af !important;
        }

        .linha-total-poupanca td:first-child {
          background: #1d4ed8 !important;
          color: #ffffff !important;
          border-left: 5px solid #1e3a8a;
        }

        .linha-saldo td {
          padding-top: 0.9rem;
          padding-bottom: 0.9rem;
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
          height: 20px;
          padding: 0 !important;
          background: #f8fafc !important;
        }

        @media (max-width: 768px) {
          .relatorio-table {
            font-size: 0.82rem;
          }
        }
      `}</style>
    </LayoutApp>
  );
}

function ResumoCard({
  titulo,
  valor,
  icone,
  classe,
}: {
  titulo: string;
  valor: number;
  icone: React.ReactNode;
  classe: string;
}) {
  return (
    <div className="col-12 col-sm-6 col-xl-3">
      <div className="card border-0 shadow-sm rounded-4 h-100">
        <div className="card-body p-4">
          <div className={`d-flex align-items-center gap-2 mb-2 ${classe}`}>
            {icone}
            <strong>{titulo}</strong>
          </div>
          <h3 className={`fw-bold mb-0 ${classe}`}>{moeda(valor)}</h3>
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
    <tr className={`linha-titulo ${classe}`}>
      <td colSpan={14}>{titulo}</td>
    </tr>
  );
}

function LinhaValores({
  linha,
  classe,
}: {
  linha: LinhaRelatorio;
  classe: string;
}) {
  return (
    <tr className={classe}>
      <td>{linha.nome}</td>
      {linha.valores.map((valor, indice) => (
        <td key={`${linha.nome}-${indice}`} className="text-end">
          {valor > 0 ? moeda(valor) : "—"}
        </td>
      ))}
      <td className="text-end fw-bold">{moeda(linha.total)}</td>
    </tr>
  );
}

function LinhaTotal({
  titulo,
  valores,
  total,
  classe,
}: {
  titulo: string;
  valores: number[];
  total: number;
  classe: string;
}) {
  return (
    <tr className={classe}>
      <td>{titulo}</td>
      {valores.map((valor, indice) => (
        <td key={`${titulo}-${indice}`} className="text-end">
          {moeda(valor)}
        </td>
      ))}
      <td className="text-end">{moeda(total)}</td>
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
      <td colSpan={14} className="text-center text-secondary py-4">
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