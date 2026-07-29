export function adicionarMeses(dataISO: string, meses: number) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const data = new Date(ano, mes - 1 + meses, dia);
  const y = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, "0");
  const d = String(data.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function gerarMesesRecorrencia(dataInicial: string, quantidade: number) {
  return Array.from({ length: Math.max(1, quantidade) }, (_, indice) => {
    const data = adicionarMeses(dataInicial, indice);
    return { indice: indice + 1, data, mes: data.slice(0, 7) };
  });
}

export function gerarIdRecorrencia() {
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
