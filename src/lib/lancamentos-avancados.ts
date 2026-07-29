export type SubcategoriaFinanceira = {
  id: string;
  userId: string;
  categoriaId: string;
  categoriaNome: string;
  nome: string;
  limiteMensal: number;
  ativo: boolean;
  createdAt?: string;
  updatedAt?: string;
};
