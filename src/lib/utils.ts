import { Lancamento, MetaMensal } from "@/lib/types";

export const moeda = (valor: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(valor || 0));

export const mesAtual = () => new Date().toISOString().slice(0, 7);

export const hoje = () => new Date().toISOString().slice(0, 10);

export const mesDaData = (data: string) => String(data || "").slice(0, 7);

export function adicionarMeses(dataIso: string, quantidade: number) {
  const data = new Date(`${dataIso}T12:00:00`);
  const dia = data.getDate();
  data.setMonth(data.getMonth() + quantidade);
  if (data.getDate() !== dia) data.setDate(0);
  return data.toISOString().slice(0, 10);
}

export function gerarAnaliseIA(
  lancamentos: Lancamento[],
  metas: MetaMensal[] = [],
) {
  const validos = lancamentos.filter((item) => !item.estornado);

  const totalReceitas = validos
    .filter((item) => item.tipo === "receita")
    .reduce((total, item) => total + Number(item.valor || 0), 0);

  const totalDespesas = validos
    .filter((item) => item.tipo === "despesa" || item.tipo === "cartao")
    .reduce((total, item) => total + Number(item.valor || 0), 0);

  const totalPoupanca = validos
    .filter((item) => item.tipo === "poupanca")
    .reduce((total, item) => total + Number(item.valor || 0), 0);

  const porCategoria = new Map<string, number>();
  validos
    .filter((item) => item.tipo === "despesa" || item.tipo === "cartao")
    .forEach((item) => {
      const nome = item.categoriaNome || "Sem categoria";
      porCategoria.set(
        nome,
        (porCategoria.get(nome) || 0) + Number(item.valor || 0),
      );
    });

  const ranking = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);

  const alertas = metas
    .map((meta) => {
      const gasto = validos
        .filter(
          (item) =>
            item.categoriaId === meta.categoriaId &&
            (item.tipo === "despesa" || item.tipo === "cartao"),
        )
        .reduce((total, item) => total + Number(item.valor || 0), 0);

      const percentual =
        Number(meta.limite || 0) > 0
          ? (gasto / Number(meta.limite)) * 100
          : 0;

      return {
        categoria: meta.categoriaNome,
        gasto,
        limite: Number(meta.limite || 0),
        percentual,
        texto:
          percentual >= 100
            ? `${meta.categoriaNome} ultrapassou a meta.`
            : percentual >= 80
              ? `${meta.categoriaNome} já consumiu ${percentual.toFixed(0)}% da meta.`
              : "",
      };
    })
    .filter((item) => item.texto);

  return {
    totalReceitas,
    totalDespesas,
    totalPoupanca,
    saldo: totalReceitas - totalDespesas - totalPoupanca,
    ranking,
    alertas,
  };
}
