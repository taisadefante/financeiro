# Sistema financeiro completo

Substitua os arquivos correspondentes no projeto.

## Arquivos

- `src/lib/types.ts`
- `src/lib/utils.ts`
- `src/lib/financeiro.ts`
- `src/components/LancamentoRapido.tsx`
- `src/app/page.tsx`
- `src/app/contas/page.tsx`
- `src/app/cartoes/page.tsx`
- `src/app/lancamentos/page.tsx`
- `src/app/movimentacoes/page.tsx`
- `firestore.rules`
- `firestore.indexes.json`

## Regra financeira

O saldo atual das contas não é salvo diretamente.

Ele é calculado assim:

`saldoInicial + entradas - saídas`

A coleção `movimentacoes` é a fonte do extrato e do saldo.

Compras no cartão entram no orçamento no mês da compra. O dinheiro somente
sai da conta quando a fatura é paga.

## Menu

Adicione a rota `/movimentacoes` ao seu `LayoutApp`, caso ela ainda não
esteja no menu.

## Firebase

Depois de substituir as regras e índices:

```bash
firebase deploy --only firestore:rules
firebase deploy --only firestore:indexes
```
