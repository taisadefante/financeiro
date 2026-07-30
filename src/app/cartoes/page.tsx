"use client";

import LayoutApp from "@/components/LayoutApp";
import { useAuth } from "@/components/AuthProvider";
import { db } from "@/lib/firebase";
import {
  calcularLimiteDisponivel,
} from "@/lib/financeiro";
import { Cartao, Categoria, ContaCorrente, Lancamento } from "@/lib/types";
import { mesAtual, moeda, hoje } from "@/lib/utils";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  Ban,
  CreditCard,
  Eye,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";

type AssinaturaCartao = {
  id: string;
  userId: string;
  descricao: string;
  valor: number;
  cartaoId: string;
  cartaoNome: string;
  categoriaId: string;
  categoriaNome: string;
  dataInicio: string;
  diaCobranca: number;
  ativa: boolean;
  canceladaAPartirDe?: string;
  createdAt?: string;
  updatedAt?: string;
};

type LancamentoCartao = Lancamento & {
  cartaoId?: string;
  cartaoNome?: string;
  parcelaAtual?: number;
  numeroParcela?: number;
  totalParcelas?: number;
  parcelas?: number;
  assinaturaId?: string;
  recorrente?: boolean;
  competencia?: string;
  dataCompra?: string;
  grupoParcelamento?: string;
  partePaga?: boolean;
  dataPagamento?: string;
  contaPagamentoId?: string;
  contaPagamentoNome?: string;
  formaPagamento?: string;
};

export default function CartoesPage() {
  const { user } = useAuth();

  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [contas, setContas] = useState<ContaCorrente[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [assinaturas, setAssinaturas] = useState<AssinaturaCartao[]>([]);
  const [mes, setMes] = useState(mesAtual());
  const [salvando, setSalvando] = useState(false);

  const [modalCartao, setModalCartao] = useState(false);
  const [cartaoEditando, setCartaoEditando] = useState<Cartao | null>(null);
  const [cartaoDetalhes, setCartaoDetalhes] = useState<Cartao | null>(null);
  const [modalCompra, setModalCompra] = useState(false);
  const [modalPagar, setModalPagar] = useState<Cartao | null>(null);
  const [lancamentoEditando, setLancamentoEditando] = useState<Lancamento | null>(null);

  const [nome, setNome] = useState("");
  const [limite, setLimite] = useState(0);
  const [fechamento, setFechamento] = useState(5);
  const [vencimento, setVencimento] = useState(10);

  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState(0);
  const [cartaoId, setCartaoId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [data, setData] = useState(hoje());
  const [competenciaInicial, setCompetenciaInicial] = useState(adicionarMes(hoje().slice(0, 7), 1));
  const [parcelas, setParcelas] = useState(1);
  const [compraRecorrente, setCompraRecorrente] = useState(false);
  const [contaPagamentoId, setContaPagamentoId] = useState("");

  const [buscaGlobal, setBuscaGlobal] = useState("");
  const [filtroCartaoGlobal, setFiltroCartaoGlobal] = useState("");
  const [filtroCategoriaGlobal, setFiltroCategoriaGlobal] = useState("");
  const [filtroDataInicial, setFiltroDataInicial] = useState("");
  const [filtroDataFinal, setFiltroDataFinal] = useState("");

  useEffect(() => {
    if (!user) return;

    const filtro = where("userId", "==", user.uid);

    const u1 = onSnapshot(query(collection(db, "cartoes"), filtro), (snap) =>
      setCartoes(snap.docs.map((item) => ({ id: item.id, ...item.data() })) as Cartao[]),
    );

    const u2 = onSnapshot(query(collection(db, "contas"), filtro), (snap) =>
      setContas(
        snap.docs.map((item) => ({ id: item.id, ...item.data() })) as ContaCorrente[],
      ),
    );

    const u3 = onSnapshot(query(collection(db, "categorias"), filtro), (snap) =>
      setCategorias(
        snap.docs.map((item) => ({ id: item.id, ...item.data() })) as Categoria[],
      ),
    );

    const u4 = onSnapshot(query(collection(db, "lancamentos"), filtro), (snap) =>
      setLancamentos(
        snap.docs.map((item) => ({ id: item.id, ...item.data() })) as Lancamento[],
      ),
    );

    const u5 = onSnapshot(query(collection(db, "assinaturasCartao"), filtro), (snap) =>
      setAssinaturas(
        snap.docs.map((item) => ({ id: item.id, ...item.data() })) as AssinaturaCartao[],
      ),
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [user]);

  useEffect(() => {
    if (!user || !mes || assinaturas.length === 0) return;

    const gerarLancamentosDoMes = async () => {
      const assinaturasValidas = assinaturas.filter((assinatura) => {
        const mesInicio = assinatura.dataInicio.slice(0, 7);
        const antesDoCancelamento =
          !assinatura.canceladaAPartirDe || mes < assinatura.canceladaAPartirDe;

        return assinatura.ativa && mes >= mesInicio && antesDoCancelamento;
      });

      await Promise.all(
        assinaturasValidas.map(async (assinatura) => {
          const jaExiste = lancamentos.some((lancamento) => {
            const item = lancamento as LancamentoCartao;
            return item.assinaturaId === assinatura.id && item.competencia === mes;
          });

          if (jaExiste) return;

          const dataLancamento = montarDataDaCompetencia(mes, assinatura.diaCobranca);
          const idDeterministico = `${assinatura.id}_${mes}`;

          await setDoc(doc(db, "lancamentos", idDeterministico), {
            userId: user.uid,
            descricao: assinatura.descricao,
            valor: Number(assinatura.valor),
            tipo: "cartao",
            categoriaId: assinatura.categoriaId,
            categoriaNome: assinatura.categoriaNome,
            data: dataLancamento,
            cartaoId: assinatura.cartaoId,
            cartaoNome: assinatura.cartaoNome,
            parcelas: 1,
            parcelaAtual: 1,
            totalParcelas: 1,
            recorrente: true,
            assinaturaId: assinatura.id,
            competencia: mes,
            pago: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }),
      );
    };

    void gerarLancamentosDoMes();
  }, [assinaturas, lancamentos, mes, user]);

  useEffect(() => {
    if (!modalCompra || lancamentoEditando || !cartaoId || !data) return;

    const cartaoSelecionado = cartoes.find((cartao) => cartao.id === cartaoId);
    if (!cartaoSelecionado) return;

    setCompetenciaInicial(
      calcularCompetenciaFatura(data, Number(cartaoSelecionado.fechamento || 1)),
    );
  }, [cartaoId, cartoes, data, lancamentoEditando, modalCompra]);

  const lancamentosDoCartao = useMemo(() => {
    if (!cartaoDetalhes) return [];

    return lancamentos
      .filter((lancamento) => {
        const pertenceAoCartao = obterCartaoId(lancamento) === cartaoDetalhes.id;
        const competencia = obterCompetenciaLancamento(lancamento);
        return pertenceAoCartao && competencia === mes;
      })
      .sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
  }, [cartaoDetalhes, lancamentos, mes]);

  const totalModalCartao = useMemo(
    () =>
      lancamentosDoCartao.reduce(
        (total, lancamento) => total + Number(lancamento.valor || 0),
        0,
      ),
    [lancamentosDoCartao],
  );

  const lancamentosFaturaAberta = useMemo(() => {
    if (!modalPagar) return [];

    return obterLancamentosFaturaAberta(
      modalPagar.id,
      lancamentos,
      mes,
    );
  }, [modalPagar, lancamentos, mes]);

  const totalFaturaAberta = useMemo(
    () =>
      lancamentosFaturaAberta.reduce(
        (total, lancamento) =>
          total + Number(lancamento.valor || 0),
        0,
      ),
    [lancamentosFaturaAberta],
  );

  const lancamentosGlobaisFiltrados = useMemo(() => {
    const termo = normalizarTexto(buscaGlobal);

    return lancamentos
      // O filtro global desta página deve considerar somente compras realmente
      // vinculadas a um dos cartões cadastrados. Lançamentos de conta, receita,
      // despesa comum ou qualquer registro sem cartaoId ficam de fora.
      .filter((lancamento) => {
        const idCartao = obterCartaoId(lancamento);
        return Boolean(idCartao && cartoes.some((cartao) => cartao.id === idCartao));
      })
      .filter((lancamento) => {
        const idCartao = obterCartaoId(lancamento);
        const cartao = cartoes.find((item) => item.id === idCartao);
        const item = lancamento as LancamentoCartao;
        const nomeCartao = item.cartaoNome || cartao?.nome || "Cartão não identificado";

        const correspondeBusca = !termo || normalizarTexto([
          lancamento.descricao,
          lancamento.categoriaNome,
          nomeCartao,
          lancamento.valor,
          lancamento.data,
          item.dataCompra,
          item.competencia,
          formatarCompetencia(obterCompetenciaLancamento(lancamento)),
        ].join(" ")).includes(termo);

        // A busca por texto é global em todos os meses.
        // Quando não há texto digitado, os filtros permanecem limitados
        // ao mês selecionado no topo da página.
        const buscaTextoAtiva = Boolean(termo);

        const correspondeMes =
          buscaTextoAtiva ||
          obterCompetenciaLancamento(lancamento) === mes;

        const correspondeCartao =
          !filtroCartaoGlobal || idCartao === filtroCartaoGlobal;

        const correspondeCategoria =
          !filtroCategoriaGlobal || lancamento.categoriaId === filtroCategoriaGlobal;

        const dataLancamento = String(
          item.dataCompra || lancamento.data || "",
        ).slice(0, 10);

        const correspondeDataInicial =
          !filtroDataInicial || dataLancamento >= filtroDataInicial;

        const correspondeDataFinal =
          !filtroDataFinal || dataLancamento <= filtroDataFinal;

        return (
          correspondeMes &&
          correspondeBusca &&
          correspondeCartao &&
          correspondeCategoria &&
          correspondeDataInicial &&
          correspondeDataFinal
        );
      })
      .sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
  }, [
    buscaGlobal,
    cartoes,
    filtroCartaoGlobal,
    filtroCategoriaGlobal,
    filtroDataFinal,
    filtroDataInicial,
    lancamentos,
    mes,
  ]);

  const totalGlobalFiltrado = useMemo(
    () =>
      lancamentosGlobaisFiltrados.reduce(
        (total, lancamento) => total + Number(lancamento.valor || 0),
        0,
      ),
    [lancamentosGlobaisFiltrados],
  );

  const filtrosGlobaisAtivos = Boolean(
    buscaGlobal.trim() ||
      filtroCartaoGlobal ||
      filtroCategoriaGlobal ||
      filtroDataInicial ||
      filtroDataFinal,
  );

  function limparFiltrosGlobais() {
    setBuscaGlobal("");
    setFiltroCartaoGlobal("");
    setFiltroCategoriaGlobal("");
    setFiltroDataInicial("");
    setFiltroDataFinal("");
  }

  function limparFormularioCartao() {
    setNome("");
    setLimite(0);
    setFechamento(5);
    setVencimento(10);
    setCartaoEditando(null);
  }

  function abrirNovoCartao() {
    limparFormularioCartao();
    setModalCartao(true);
  }

  function abrirEdicaoCartao(cartao: Cartao) {
    setCartaoEditando(cartao);
    setNome(cartao.nome || "");
    setLimite(Number(cartao.limite || 0));
    setFechamento(Number(cartao.fechamento || 5));
    setVencimento(Number(cartao.vencimento || 10));
    setModalCartao(true);
  }

  function fecharModalCartao() {
    setModalCartao(false);
    limparFormularioCartao();
  }

  function limparFormularioCompra() {
    setDescricao("");
    setValor(0);
    setCartaoId("");
    setCategoriaId("");
    const dataAtual = hoje();
    setData(dataAtual);
    setCompetenciaInicial(adicionarMes(dataAtual.slice(0, 7), 1));
    setParcelas(1);
    setCompraRecorrente(false);
    setLancamentoEditando(null);
  }

  function abrirNovaCompra(cartao?: Cartao) {
    limparFormularioCompra();

    const dataAtual = hoje();
    setCartaoId(cartao?.id || "");
    setCompetenciaInicial(
      cartao
        ? calcularCompetenciaFatura(dataAtual, Number(cartao.fechamento || 1))
        : adicionarMes(dataAtual.slice(0, 7), 1),
    );
    setModalCompra(true);
  }

  function abrirEdicaoLancamento(lancamento: Lancamento) {
    const item = lancamento as LancamentoCartao;

    setLancamentoEditando(lancamento);
    setDescricao(lancamento.descricao || "");
    setValor(Number(lancamento.valor || 0));
    setCartaoId(obterCartaoId(lancamento));
    setCategoriaId(lancamento.categoriaId || "");
    setData(item.dataCompra || lancamento.data || hoje());
    setCompetenciaInicial(obterCompetenciaLancamento(lancamento));
    setParcelas(Number(item.totalParcelas || item.parcelas || 1));
    setCompraRecorrente(Boolean(item.recorrente));
    setModalCompra(true);
  }

  function fecharModalCompra() {
    setModalCompra(false);
    limparFormularioCompra();
  }

  async function salvarCartao(e: FormEvent) {
    e.preventDefault();
    if (!user) return;

    setSalvando(true);

    try {
      const dados = {
        nome: nome.trim(),
        limite: Number(limite),
        fechamento: Number(fechamento),
        vencimento: Number(vencimento),
        ativo: true,
        updatedAt: new Date().toISOString(),
      };

      if (cartaoEditando) {
        await updateDoc(doc(db, "cartoes", cartaoEditando.id), dados);
      } else {
        await addDoc(collection(db, "cartoes"), {
          ...dados,
          userId: user.uid,
          createdAt: new Date().toISOString(),
        });
      }

      fecharModalCartao();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Erro ao salvar cartão.");
    } finally {
      setSalvando(false);
    }
  }

  async function salvarCompra(e: FormEvent) {
    e.preventDefault();
    if (!user) return;

    const cartao = cartoes.find((item) => item.id === cartaoId);
    const categoria = categorias.find((item) => item.id === categoriaId);

    if (!cartao) {
      alert("Selecione um cartão.");
      return;
    }

    setSalvando(true);

    try {
      if (lancamentoEditando) {
        const itemEditando = lancamentoEditando as LancamentoCartao;
        const parcelaAtual = Number(
          itemEditando.parcelaAtual || itemEditando.numeroParcela || 1,
        );
        const totalParcelas = Number(
          itemEditando.totalParcelas || itemEditando.parcelas || 1,
        );
        const grupoParcelamento = itemEditando.grupoParcelamento || "";
        const diaCompra = Number(data.slice(8, 10)) || 1;
        const agora = new Date().toISOString();

        const editarParcelamentoInteiro =
          parcelaAtual === 1 &&
          totalParcelas > 1 &&
          Boolean(grupoParcelamento);

        if (editarParcelamentoInteiro) {
          const parcelasDoGrupo = lancamentos
            .filter((registro) => {
              const parcela = registro as LancamentoCartao;

              return (
                parcela.grupoParcelamento === grupoParcelamento &&
                obterCartaoId(registro) === obterCartaoId(lancamentoEditando)
              );
            })
            .sort((a, b) => {
              const parcelaA = a as LancamentoCartao;
              const parcelaB = b as LancamentoCartao;

              return (
                Number(parcelaA.parcelaAtual || parcelaA.numeroParcela || 1) -
                Number(parcelaB.parcelaAtual || parcelaB.numeroParcela || 1)
              );
            });

          const confirmarAlteracao = window.confirm(
            `Você está editando a primeira parcela de um parcelamento com ${parcelasDoGrupo.length} parcela(s). ` +
              "Deseja aplicar a alteração em todas as parcelas?",
          );

          if (!confirmarAlteracao) {
            setSalvando(false);
            return;
          }

          await Promise.all(
            parcelasDoGrupo.map((registro) => {
              const parcela = registro as LancamentoCartao;
              const indiceParcela =
                Number(parcela.parcelaAtual || parcela.numeroParcela || 1) - 1;
              const competenciaParcela = adicionarMes(
                competenciaInicial,
                Math.max(0, indiceParcela),
              );

              return updateDoc(doc(db, "lancamentos", registro.id), {
                descricao: descricao.trim(),
                valor: Number(valor),
                categoriaId,
                categoriaNome: categoria?.nome || "Sem categoria",
                data: montarDataDaCompetencia(competenciaParcela, diaCompra),
                dataCompra: data,
                competencia: competenciaParcela,
                cartaoId: cartao.id,
                cartaoNome: cartao.nome,
                updatedAt: agora,
              });
            }),
          );
        } else {
          await updateDoc(doc(db, "lancamentos", lancamentoEditando.id), {
            descricao: descricao.trim(),
            valor: Number(valor),
            categoriaId,
            categoriaNome: categoria?.nome || "Sem categoria",
            data: montarDataDaCompetencia(competenciaInicial, diaCompra),
            dataCompra: data,
            competencia: competenciaInicial,
            cartaoId: cartao.id,
            cartaoNome: cartao.nome,
            updatedAt: agora,
          });
        }
      } else if (compraRecorrente) {
        const assinaturaRef = await addDoc(collection(db, "assinaturasCartao"), {
          userId: user.uid,
          descricao: descricao.trim(),
          valor: Number(valor),
          cartaoId: cartao.id,
          cartaoNome: cartao.nome,
          categoriaId,
          categoriaNome: categoria?.nome || "Sem categoria",
          dataInicio: montarDataDaCompetencia(competenciaInicial, Number(data.slice(8, 10))),
          competenciaInicial,
          diaCobranca: Number(data.slice(8, 10)),
          ativa: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });

        const dataPrimeiraCobranca = montarDataDaCompetencia(
          competenciaInicial,
          Number(data.slice(8, 10)),
        );

        await setDoc(doc(db, "lancamentos", `${assinaturaRef.id}_${competenciaInicial}`), {
          userId: user.uid,
          descricao: descricao.trim(),
          valor: Number(valor),
          tipo: "cartao",
          categoriaId,
          categoriaNome: categoria?.nome || "Sem categoria",
          data: dataPrimeiraCobranca,
          dataCompra: data,
          cartaoId: cartao.id,
          cartaoNome: cartao.nome,
          parcelas: 1,
          parcelaAtual: 1,
          totalParcelas: 1,
          recorrente: true,
          assinaturaId: assinaturaRef.id,
          competencia: competenciaInicial,
          pago: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        const quantidadeParcelas = Math.max(1, Number(parcelas) || 1);
        const valorTotalEmCentavos = Math.round(Number(valor) * 100);
        const valorBaseEmCentavos = Math.floor(valorTotalEmCentavos / quantidadeParcelas);
        const diferencaEmCentavos =
          valorTotalEmCentavos - valorBaseEmCentavos * quantidadeParcelas;
        const grupoParcelamento =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const diaCompra = Number(data.slice(8, 10)) || 1;

        await Promise.all(
          Array.from({ length: quantidadeParcelas }, (_, indice) => {
            const competenciaParcela = adicionarMes(competenciaInicial, indice);
            const valorParcelaEmCentavos =
              valorBaseEmCentavos + (indice < diferencaEmCentavos ? 1 : 0);

            return addDoc(collection(db, "lancamentos"), {
              userId: user.uid,
              descricao: descricao.trim(),
              valor: valorParcelaEmCentavos / 100,
              tipo: "cartao",
              categoriaId,
              categoriaNome: categoria?.nome || "Sem categoria",
              data: montarDataDaCompetencia(competenciaParcela, diaCompra),
              dataCompra: data,
              competencia: competenciaParcela,
              cartaoId: cartao.id,
              cartaoNome: cartao.nome,
              parcelas: quantidadeParcelas,
              parcelaAtual: indice + 1,
              totalParcelas: quantidadeParcelas,
              grupoParcelamento,
              recorrente: false,
              pago: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          }),
        );
      }

      fecharModalCompra();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Erro ao salvar lançamento.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluirCartao(cartao: Cartao) {
    const relacionados = lancamentos.filter(
      (lancamento) => obterCartaoId(lancamento) === cartao.id,
    );

    const mensagem = relacionados.length
      ? `Excluir o cartão \"${cartao.nome}\" e seus ${relacionados.length} lançamento(s)? Esta ação não pode ser desfeita.`
      : `Excluir o cartão \"${cartao.nome}\"? Esta ação não pode ser desfeita.`;

    if (!window.confirm(mensagem)) return;

    setSalvando(true);

    try {
      await Promise.all([
        ...relacionados.map((lancamento) =>
          deleteDoc(doc(db, "lancamentos", lancamento.id)),
        ),
        deleteDoc(doc(db, "cartoes", cartao.id)),
      ]);

      if (cartaoDetalhes?.id === cartao.id) {
        setCartaoDetalhes(null);
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : "Erro ao excluir cartão.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluirLancamento(lancamento: Lancamento) {
    const item = lancamento as LancamentoCartao;
    const parcelaAtual = Number(item.parcelaAtual || item.numeroParcela || 1);
    const totalParcelas = Number(item.totalParcelas || item.parcelas || 1);
    const grupoParcelamento = item.grupoParcelamento || "";

    const excluirParcelamentoInteiro =
      parcelaAtual === 1 &&
      totalParcelas > 1 &&
      Boolean(grupoParcelamento);

    if (excluirParcelamentoInteiro) {
      const parcelasDoGrupo = lancamentos.filter((registro) => {
        const parcela = registro as LancamentoCartao;

        return (
          parcela.grupoParcelamento === grupoParcelamento &&
          obterCartaoId(registro) === obterCartaoId(lancamento)
        );
      });

      const confirmar = window.confirm(
        `A primeira parcela pertence a um parcelamento com ${parcelasDoGrupo.length} parcela(s). ` +
          `Deseja excluir todas as parcelas de "${lancamento.descricao}"?`,
      );

      if (!confirmar) return;

      setSalvando(true);

      try {
        await Promise.all(
          parcelasDoGrupo.map((registro) =>
            deleteDoc(doc(db, "lancamentos", registro.id)),
          ),
        );
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Erro ao excluir o parcelamento.",
        );
      } finally {
        setSalvando(false);
      }

      return;
    }

    const confirmar = window.confirm(
      grupoParcelamento && totalParcelas > 1
        ? `Excluir somente a parcela ${parcelaAtual}/${totalParcelas} de "${lancamento.descricao}"?`
        : `Excluir o lançamento "${lancamento.descricao}"?`,
    );

    if (!confirmar) return;

    setSalvando(true);

    try {
      await deleteDoc(doc(db, "lancamentos", lancamento.id));
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Erro ao excluir lançamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function cancelarAssinatura(lancamento: Lancamento) {
    const item = lancamento as LancamentoCartao;
    if (!item.assinaturaId) return;

    const competenciaCancelamento = item.competencia || String(lancamento.data || "").slice(0, 7);
    const mensagem =
      `Cancelar a assinatura "${lancamento.descricao}" a partir de ${formatarCompetencia(competenciaCancelamento)}? ` +
      "O lançamento deste mês será mantido e os meses seguintes não serão gerados.";

    if (!window.confirm(mensagem)) return;

    setSalvando(true);
    try {
      await updateDoc(doc(db, "assinaturasCartao", item.assinaturaId), {
        ativa: false,
        canceladaAPartirDe: adicionarMes(competenciaCancelamento, 1),
        updatedAt: new Date().toISOString(),
      });

      const mesSeguinte = adicionarMes(competenciaCancelamento, 1);
      const futuros = lancamentos.filter((registro) => {
        const recorrente = registro as LancamentoCartao;
        return (
          recorrente.assinaturaId === item.assinaturaId &&
          String(recorrente.competencia || registro.data || "").slice(0, 7) >= mesSeguinte
        );
      });

      await Promise.all(
        futuros.map((registro) => deleteDoc(doc(db, "lancamentos", registro.id))),
      );
    } catch (error) {
      alert(error instanceof Error ? error.message : "Erro ao cancelar assinatura.");
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarPagamentoFatura(e: FormEvent) {
    e.preventDefault();

    if (!user || !modalPagar || salvando) {
      return;
    }

    const conta = contas.find(
      (item) => item.id === contaPagamentoId,
    );

    if (!conta) {
      alert("Selecione a conta usada no pagamento.");
      return;
    }

    const itensDaFatura =
      obterLancamentosFaturaAberta(
        modalPagar.id,
        lancamentos,
        mes,
      );

    const valorDaFatura =
      itensDaFatura.reduce(
        (total, lancamento) =>
          total +
          Number(lancamento.valor || 0),
        0,
      );

    if (
      itensDaFatura.length === 0 ||
      valorDaFatura <= 0
    ) {
      alert(
        `Não há fatura em aberto para ${formatarCompetencia(
          mes,
        )}.`,
      );
      return;
    }

    const confirmar = window.confirm(
      `Confirmar o pagamento da fatura de ${modalPagar.nome} no valor de ${moeda(
        valorDaFatura,
      )}?`,
    );

    if (!confirmar) return;

    setSalvando(true);

    try {
      const agora =
        new Date().toISOString();

      const dataPagamento =
        hoje();

      const batch = writeBatch(db);

      /*
       * A movimentação e todos os lançamentos são
       * gravados no mesmo batch. Assim, a fatura
       * não fica parcialmente paga se ocorrer erro.
       */
      const movimentacaoRef = doc(
        collection(
          db,
          "movimentacoes",
        ),
      );

      batch.set(movimentacaoRef, {
        userId: user.uid,

        tipo: "saida",
        origem: "pagamento_fatura",
        categoriaMovimentacao:
          "pagamento_cartao",

        valor: valorDaFatura,

        data: dataPagamento,
        dataPagamento,

        descricao: `Pagamento da fatura ${modalPagar.nome} - ${formatarCompetencia(
          mes,
        )}`,

        contaOrigemId: conta.id,
        contaOrigemNome: conta.nome,

        contaId: conta.id,
        contaNome: conta.nome,

        cartaoId: modalPagar.id,
        cartaoNome:
          modalPagar.nome,

        competencia: mes,

        quantidadeLancamentos:
          itensDaFatura.length,

        createdAt: agora,
        updatedAt: agora,
      });

      itensDaFatura.forEach(
        (lancamento) => {
          const lancamentoRef = doc(
            db,
            "lancamentos",
            lancamento.id,
          );

          batch.update(
            lancamentoRef,
            {
              pago: true,

              status: "pago",

              dataPagamento,

              contaPagamentoId:
                conta.id,

              contaPagamentoNome:
                conta.nome,

              contaNome: conta.nome,

              formaPagamento:
                "conta_corrente",

              movimentacaoPagamentoId:
                movimentacaoRef.id,

              valorOriginal:
                Number(
                  (
                    lancamento as Lancamento & {
                      valorOriginal?: number;
                    }
                  ).valorOriginal ??
                    lancamento.valor ??
                    0,
                ),

              valorPagoAcumulado:
                Number(
                  (
                    lancamento as Lancamento & {
                      valorOriginal?: number;
                    }
                  ).valorOriginal ??
                    lancamento.valor ??
                    0,
                ),

              updatedAt: agora,
            },
          );
        },
      );

      await batch.commit();

      setModalPagar(null);
      setContaPagamentoId("");
    } catch (error) {
      console.error(
        "Erro ao pagar fatura:",
        error,
      );

      alert(
        error instanceof Error
          ? error.message
          : "Erro ao pagar fatura.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <LayoutApp>
      <div className="container-fluid px-0">
        <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-4">
          <div>
            <h1 className="fw-bold mb-1">Cartões</h1>
            <p className="text-secondary mb-0">
              Clique em um cartão para visualizar e administrar todos os lançamentos.
            </p>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <input
              type="month"
              className="form-control"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
            />

            <button className="btn btn-outline-primary" onClick={() => abrirNovaCompra()}>
              <Receipt size={18} className="me-2" /> Nova compra
            </button>

            <button className="btn btn-primary" onClick={abrirNovoCartao}>
              <Plus size={18} className="me-2" /> Novo cartão
            </button>
          </div>
        </div>

        <div className="card border-0 shadow-sm rounded-4 mb-4">
          <div className="card-body p-4">
            <div className="d-flex flex-column flex-xl-row justify-content-between gap-3 mb-3">
              <div>
                <h5 className="fw-bold mb-1">
                  <Search size={20} className="me-2 text-primary" />
                  Filtro de lançamentos dos cartões
                </h5>
                <p className="text-secondary mb-0">
                  Digite para pesquisar globalmente em todos os meses e cartões cadastrados.
                </p>
              </div>

              <div className="text-xl-end">
                {filtrosGlobaisAtivos ? (
                  <>
                    <small className="text-secondary d-block">
                      {buscaGlobal.trim()
                        ? "Total encontrado na busca global"
                        : `Total encontrado em ${formatarCompetencia(mes)}`}
                    </small>
                    <strong className="fs-5 text-danger">
                      {moeda(totalGlobalFiltrado)}
                    </strong>
                  </>
                ) : (
                  <small className="text-secondary">
                    Use um dos campos abaixo para localizar um lançamento.
                  </small>
                )}
              </div>
            </div>

            <div className="row g-3">
              <div className="col-12 col-lg-4">
                <label className="form-label">Buscar</label>
                <input
                  className="form-control"
                  placeholder="Descrição, categoria, cartão, valor, data ou mês"
                  value={buscaGlobal}
                  onChange={(e) => setBuscaGlobal(e.target.value)}
                />
              </div>

              <div className="col-12 col-md-6 col-lg-2">
                <label className="form-label">Cartão</label>
                <select
                  className="form-select"
                  value={filtroCartaoGlobal}
                  onChange={(e) => setFiltroCartaoGlobal(e.target.value)}
                >
                  <option value="">Todos</option>
                  {cartoes.map((cartao) => (
                    <option key={cartao.id} value={cartao.id}>
                      {cartao.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-md-6 col-lg-2">
                <label className="form-label">Categoria</label>
                <select
                  className="form-select"
                  value={filtroCategoriaGlobal}
                  onChange={(e) => setFiltroCategoriaGlobal(e.target.value)}
                >
                  <option value="">Todas</option>
                  {categorias
                    .filter((categoria) => categoria.tipo !== "receita")
                    .map((categoria) => (
                      <option key={categoria.id} value={categoria.id}>
                        {categoria.nome}
                      </option>
                    ))}
                </select>
              </div>

              <div className="col-6 col-lg-2">
                <label className="form-label">Data inicial</label>
                <input
                  type="date"
                  className="form-control"
                  value={filtroDataInicial}
                  onChange={(e) => setFiltroDataInicial(e.target.value)}
                />
              </div>

              <div className="col-6 col-lg-2">
                <label className="form-label">Data final</label>
                <input
                  type="date"
                  className="form-control"
                  value={filtroDataFinal}
                  onChange={(e) => setFiltroDataFinal(e.target.value)}
                />
              </div>
            </div>

            {filtrosGlobaisAtivos && (
              <>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
                  <small className="text-secondary">
                    {lancamentosGlobaisFiltrados.length} lançamento(s) encontrado(s){" "}
                    {buscaGlobal.trim()
                      ? "em todos os meses"
                      : `em ${formatarCompetencia(mes)}`}
                  </small>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={limparFiltrosGlobais}
                  >
                    Limpar filtros
                  </button>
                </div>

                <div className="table-responsive mt-3">
                  <table className="table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Cartão</th>
                        <th>Descrição</th>
                        <th>Categoria</th>
                        <th>Fatura</th>
                        <th>Parcela</th>
                        <th className="text-end">Valor</th>
                        <th className="text-end">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lancamentosGlobaisFiltrados.map((lancamento) => {
                        const item = lancamento as LancamentoCartao;
                        const idCartao = obterCartaoId(lancamento);
                        const cartao = cartoes.find((registro) => registro.id === idCartao);
                        const parcelaAtual = item.parcelaAtual || item.numeroParcela;
                        const totalParcelas = item.totalParcelas || item.parcelas;

                        return (
                          <tr key={lancamento.id}>
                            <td className="text-nowrap">{formatarData(lancamento.data)}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-link p-0 text-decoration-none fw-semibold"
                                onClick={() => cartao && setCartaoDetalhes(cartao)}
                                disabled={!cartao}
                              >
                                {item.cartaoNome || cartao?.nome || "Não identificado"}
                              </button>
                            </td>
                            <td>
                              <strong className="d-block">{lancamento.descricao}</strong>
                              <div className="d-flex flex-wrap gap-1 mt-1">
                                {lancamento.pago && (
                                  <span className="badge text-bg-success">Pago</span>
                                )}
                                {item.recorrente && (
                                  <span className="badge text-bg-primary">Assinatura mensal</span>
                                )}
                              </div>
                            </td>
                            <td>{lancamento.categoriaNome || "Sem categoria"}</td>
                            <td className="text-nowrap">
                              {formatarCompetencia(
                                obterCompetenciaLancamento(lancamento),
                              )}
                            </td>
                            <td>
                              {parcelaAtual && totalParcelas
                                ? `${parcelaAtual}/${totalParcelas}`
                                : "À vista"}
                            </td>
                            <td className="text-end fw-bold text-danger">
                              {moeda(Number(lancamento.valor || 0))}
                            </td>
                            <td>
                              <div className="d-flex justify-content-end gap-2">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-primary"
                                  title={
                                    Number(
                                      item.parcelaAtual || item.numeroParcela || 1,
                                    ) === 1 &&
                                    Number(
                                      item.totalParcelas || item.parcelas || 1,
                                    ) > 1 &&
                                    Boolean(item.grupoParcelamento)
                                      ? "Editar todas as parcelas"
                                      : "Editar somente esta parcela"
                                  }
                                  onClick={() => abrirEdicaoLancamento(lancamento)}
                                >
                                  <Pencil size={15} />
                                </button>
                                {item.recorrente && item.assinaturaId && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-warning"
                                    title="Cancelar próximos meses"
                                    disabled={salvando}
                                    onClick={() => void cancelarAssinatura(lancamento)}
                                  >
                                    <Ban size={15} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  title={
                                    Number(
                                      item.parcelaAtual || item.numeroParcela || 1,
                                    ) === 1 &&
                                    Number(
                                      item.totalParcelas || item.parcelas || 1,
                                    ) > 1 &&
                                    Boolean(item.grupoParcelamento)
                                      ? "Excluir todas as parcelas"
                                      : "Excluir somente esta parcela"
                                  }
                                  disabled={salvando}
                                  onClick={() => void excluirLancamento(lancamento)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {lancamentosGlobaisFiltrados.length === 0 && (
                        <tr>
                          <td colSpan={8} className="text-center text-secondary py-5">
                            {buscaGlobal.trim()
                              ? "Nenhum lançamento encontrado na busca global."
                              : `Nenhum lançamento encontrado em ${formatarCompetencia(
                                  mes,
                                )} com os filtros informados.`}
                          </td>
                        </tr>
                      )}
                    </tbody>

                    {lancamentosGlobaisFiltrados.length > 0 && (
                      <tfoot>
                        <tr className="table-light border-top">
                          <td colSpan={6} className="fw-bold text-end py-3">
                            {buscaGlobal.trim()
                              ? "TOTAL DA BUSCA GLOBAL"
                              : `TOTAL DE ${formatarCompetencia(mes)}`}
                          </td>
                          <td className="text-end fw-bold text-danger fs-6 py-3">
                            {moeda(totalGlobalFiltrado)}
                          </td>
                          <td />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="row g-3">
          {cartoes.map((cartao) => {
            const todosLancamentosDoMes =
              obterLancamentosFatura(
                cartao.id,
                lancamentos,
                mes,
              );

            const lancamentosEmAberto =
              todosLancamentosDoMes.filter(
                (lancamento) =>
                  !Boolean(lancamento.pago) &&
                  normalizarTexto(
                    (
                      lancamento as Lancamento & {
                        status?: string;
                      }
                    ).status,
                  ) !== "pago",
              );

            const lancamentosPagos =
              todosLancamentosDoMes.filter(
                (lancamento) =>
                  Boolean(lancamento.pago) ||
                  normalizarTexto(
                    (
                      lancamento as Lancamento & {
                        status?: string;
                      }
                    ).status,
                  ) === "pago",
              );

            const valorTotalFatura =
              todosLancamentosDoMes.reduce(
                (total, lancamento) =>
                  total +
                  Number(
                    (
                      lancamento as Lancamento & {
                        valorOriginal?: number;
                      }
                    ).valorOriginal ??
                      lancamento.valor ??
                      0,
                  ),
                0,
              );

            const valorPago =
              lancamentosPagos.reduce(
                (total, lancamento) =>
                  total +
                  Number(
                    (
                      lancamento as Lancamento & {
                        valorOriginal?: number;
                      }
                    ).valorOriginal ??
                      lancamento.valor ??
                      0,
                  ),
                0,
              );

            const valorEmAberto =
              lancamentosEmAberto.reduce(
                (total, lancamento) =>
                  total +
                  Number(
                    lancamento.valor || 0,
                  ),
                0,
              );

            const ultimoPagamento =
              lancamentosPagos
                .map(
                  (lancamento) =>
                    (
                      lancamento as LancamentoCartao
                    ).dataPagamento || "",
                )
                .filter(Boolean)
                .sort((a, b) =>
                  b.localeCompare(a),
                )[0] || "";

            const contaPagamento =
              lancamentosPagos.find(
                (lancamento) =>
                  Boolean(
                    (
                      lancamento as LancamentoCartao
                    ).contaPagamentoNome,
                  ),
              ) as
                | LancamentoCartao
                | undefined;

            const faturaQuitada =
              todosLancamentosDoMes.length > 0 &&
              valorEmAberto <= 0;

            const faturaParcial =
              valorPago > 0 &&
              valorEmAberto > 0;

            const disponivel =
              calcularLimiteDisponivel(
                cartao,
                lancamentos,
              );

            const totalLancamentos =
              todosLancamentosDoMes.length;

            return (
              <div className="col-12 col-md-6 col-xl-4" key={cartao.id}>
                <div
                  className="card border-0 shadow-sm rounded-4 h-100"
                  role="button"
                  tabIndex={0}
                  onClick={() => setCartaoDetalhes(cartao)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setCartaoDetalhes(cartao);
                  }}
                  style={{ cursor: "pointer", transition: "transform .2s ease" }}
                >
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <CreditCard size={30} className="text-primary" />

                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          title="Editar cartão"
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirEdicaoCartao(cartao);
                          }}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          title="Excluir cartão"
                          disabled={salvando}
                          onClick={(e) => {
                            e.stopPropagation();
                            void excluirCartao(cartao);
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
                      <h5 className="fw-bold mb-0">{cartao.nome}</h5>

                      {faturaQuitada ? (
                        <span className="badge text-bg-success">
                          Fatura paga
                        </span>
                      ) : faturaParcial ? (
                        <span className="badge text-bg-info">
                          Pagamento parcial
                        </span>
                      ) : totalLancamentos > 0 ? (
                        <span className="badge text-bg-warning">
                          Em aberto
                        </span>
                      ) : (
                        <span className="badge text-bg-light">
                          Sem fatura
                        </span>
                      )}
                    </div>

                    <small className="text-secondary d-block mt-1">
                      {totalLancamentos} lançamento(s) em {formatarCompetencia(mes)}
                    </small>

                    <div className="row g-3 mt-1">
                      <div className="col-6">
                        <small className="text-secondary d-block">
                          Valor total
                        </small>
                        <strong className="d-block text-danger">
                          {moeda(valorTotalFatura)}
                        </strong>
                      </div>

                      <div className="col-6">
                        <small className="text-secondary d-block">
                          Valor pago
                        </small>
                        <strong className="d-block text-success">
                          {moeda(valorPago)}
                        </strong>
                      </div>

                      <div className="col-6">
                        <small className="text-secondary d-block">
                          Em aberto
                        </small>
                        <strong
                          className={
                            valorEmAberto > 0
                              ? "d-block text-warning-emphasis"
                              : "d-block text-success"
                          }
                        >
                          {moeda(valorEmAberto)}
                        </strong>
                      </div>

                      <div className="col-6">
                        <small className="text-secondary d-block">
                          Limite disponível
                        </small>
                        <strong className="d-block text-success">
                          {moeda(disponivel)}
                        </strong>
                      </div>

                      {ultimoPagamento && (
                        <div className="col-6">
                          <small className="text-secondary d-block">
                            Data do pagamento
                          </small>
                          <strong>
                            {formatarData(ultimoPagamento)}
                          </strong>
                        </div>
                      )}

                      {contaPagamento?.contaPagamentoNome && (
                        <div className="col-6">
                          <small className="text-secondary d-block">
                            Conta usada
                          </small>
                          <strong>
                            {contaPagamento.contaPagamentoNome}
                          </strong>
                        </div>
                      )}
                    </div>

                    <hr />

                    <div className="d-flex justify-content-between align-items-center gap-2">
                      <small className="text-secondary">
                        Limite total: {moeda(cartao.limite)}
                      </small>
                      <span className="badge text-bg-light">
                        Fecha dia {cartao.fechamento}
                      </span>
                    </div>

                    <div className="d-grid gap-2 mt-3">
                      <button
                        type="button"
                        className="btn btn-outline-primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCartaoDetalhes(cartao);
                        }}
                      >
                        <Eye size={17} className="me-2" /> Ver lançamentos
                      </button>

                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={valorEmAberto <= 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setModalPagar(cartao);
                        }}
                      >
                        Pagar fatura
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {cartoes.length === 0 && (
            <div className="col-12">
              <div className="card border-0 shadow-sm rounded-4">
                <div className="card-body p-5 text-center">
                  <CreditCard size={42} className="text-secondary mb-3" />
                  <h5 className="fw-bold">Nenhum cartão cadastrado</h5>
                  <p className="text-secondary mb-3">Cadastre seu primeiro cartão.</p>
                  <button className="btn btn-primary" onClick={abrirNovoCartao}>
                    <Plus size={18} className="me-2" /> Novo cartão
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {modalCartao && (
        <Modal
          titulo={cartaoEditando ? "Editar cartão" : "Novo cartão"}
          fechar={fecharModalCartao}
        >
          <form onSubmit={salvarCartao}>
            <div className="row g-3">
              <div className="col-12">
                <label className="form-label">Nome</label>
                <input
                  className="form-control"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                />
              </div>

              <div className="col-12">
                <label className="form-label">Limite</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-control"
                  value={limite || ""}
                  onChange={(e) => setLimite(Number(e.target.value))}
                  required
                />
              </div>

              <div className="col-6">
                <label className="form-label">Fechamento</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  className="form-control"
                  value={fechamento}
                  onChange={(e) => setFechamento(Number(e.target.value))}
                  required
                />
              </div>

              <div className="col-6">
                <label className="form-label">Vencimento</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  className="form-control"
                  value={vencimento}
                  onChange={(e) => setVencimento(Number(e.target.value))}
                  required
                />
              </div>
            </div>

            <button className="btn btn-primary w-100 mt-4" disabled={salvando}>
              {salvando
                ? "Salvando..."
                : cartaoEditando
                  ? "Salvar alterações"
                  : "Salvar cartão"}
            </button>
          </form>
        </Modal>
      )}

      {modalCompra && (
        <Modal
          titulo={lancamentoEditando ? "Editar lançamento" : "Nova compra no cartão"}
          fechar={fecharModalCompra}
          zIndex={lancamentoEditando ? 2300 : 2200}
        >
          <form onSubmit={salvarCompra}>
            <div className="row g-3">
              <div className="col-12">
                <label className="form-label">Descrição</label>
                <input
                  className="form-control"
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  required
                />
              </div>

              <div className={lancamentoEditando || compraRecorrente ? "col-12" : "col-6"}>
                <label className="form-label">
                  {lancamentoEditando
                    ? "Valor do lançamento"
                    : compraRecorrente
                      ? "Valor mensal"
                      : "Valor total"}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  className="form-control"
                  value={valor || ""}
                  onChange={(e) => setValor(Number(e.target.value))}
                  required
                />
              </div>

              {!lancamentoEditando && !compraRecorrente && (
                <div className="col-6">
                  <label className="form-label">Parcelas</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    className="form-control"
                    value={parcelas}
                    onChange={(e) => setParcelas(Number(e.target.value))}
                  />
                </div>
              )}

              <div className="col-12">
                <label className="form-label">Cartão</label>
                <select
                  className="form-select"
                  value={cartaoId}
                  onChange={(e) => setCartaoId(e.target.value)}
                  required
                >
                  <option value="">Selecione</option>
                  {cartoes.map((cartao) => (
                    <option key={cartao.id} value={cartao.id}>
                      {cartao.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12">
                <label className="form-label">Categoria</label>
                <select
                  className="form-select"
                  value={categoriaId}
                  onChange={(e) => setCategoriaId(e.target.value)}
                  required
                >
                  <option value="">Selecione</option>
                  {categorias
                    .filter((categoria) => categoria.tipo !== "receita")
                    .map((categoria) => (
                      <option key={categoria.id} value={categoria.id}>
                        {categoria.nome}
                      </option>
                    ))}
                </select>
              </div>

              <div className="col-12 col-md-6">
                <label className="form-label">Data da compra</label>
                <input
                  type="date"
                  className="form-control"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  required
                />
              </div>

              <div className="col-12 col-md-6">
                <label className="form-label">Fatura inicial</label>
                <input
                  type="month"
                  className="form-control"
                  value={competenciaInicial}
                  onChange={(e) => setCompetenciaInicial(e.target.value)}
                  required
                />
                <small className="text-secondary d-block mt-1">
                  Calculada automaticamente pelo fechamento do cartão. Você pode alterar.
                </small>
              </div>

              {!lancamentoEditando && (
                <div className="col-12">
                  <div className="form-check form-switch border rounded-3 p-3 ps-5">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      role="switch"
                      id="compraRecorrente"
                      checked={compraRecorrente}
                      onChange={(e) => {
                        setCompraRecorrente(e.target.checked);
                        if (e.target.checked) setParcelas(1);
                      }}
                    />
                    <label className="form-check-label fw-semibold" htmlFor="compraRecorrente">
                      Assinatura mensal sem data para terminar
                    </label>
                    <small className="text-secondary d-block mt-1">
                      Um novo lançamento será criado automaticamente a cada mês, até você cancelar.
                    </small>
                  </div>
                </div>
              )}
            </div>

            {lancamentoEditando && (
              <div className="alert alert-info mt-3 mb-0">
                A edição altera somente este lançamento. Em compras parceladas, as outras
                parcelas permanecem como estão.
              </div>
            )}

            <button className="btn btn-primary w-100 mt-4" disabled={salvando}>
              {salvando
                ? "Salvando..."
                : lancamentoEditando
                  ? "Salvar alterações"
                  : "Registrar compra"}
            </button>
          </form>
        </Modal>
      )}

      {cartaoDetalhes && (
        <Modal
          titulo={`Lançamentos de ${formatarCompetencia(mes)} - ${cartaoDetalhes.nome}`}
          fechar={() => setCartaoDetalhes(null)}
          largura={900}
        >
          <div className="d-flex flex-column flex-md-row justify-content-between gap-3 mb-4">
            <div>
              <small className="text-secondary d-block">Lançamentos do mês selecionado</small>
              <strong>{lancamentosDoCartao.length} registro(s)</strong>
              <div className="text-danger fw-bold mt-1">
                Total: {moeda(totalModalCartao)}
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => abrirEdicaoCartao(cartaoDetalhes)}
              >
                <Pencil size={17} className="me-2" /> Editar cartão
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => abrirNovaCompra(cartaoDetalhes)}
              >
                <Plus size={17} className="me-2" /> Novo lançamento
              </button>
            </div>
          </div>

          {lancamentosDoCartao.length > 0 ? (
            <div className="table-responsive border rounded-4">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="text-nowrap">Data</th>
                    <th>Descrição</th>
                    <th>Categoria</th>
                    <th className="text-nowrap">Fatura</th>
                    <th className="text-nowrap">Parcela/Tipo</th>
                    <th>Status</th>
                    <th className="text-end">Valor</th>
                    <th className="text-end">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {lancamentosDoCartao.map((lancamento) => {
                    const item = lancamento as LancamentoCartao;
                    const parcelaAtual = item.parcelaAtual || item.numeroParcela;
                    const totalParcelas = item.totalParcelas || item.parcelas;
                    const competencia = obterCompetenciaLancamento(lancamento);
                    const parcelaTipo = item.recorrente
                      ? "Assinatura"
                      : parcelaAtual && totalParcelas
                        ? `${parcelaAtual}/${totalParcelas}`
                        : "À vista";

                    return (
                      <tr key={lancamento.id}>
                        <td className="text-nowrap">
                          {formatarData(item.dataCompra || lancamento.data)}
                        </td>
                        <td>
                          <strong>{lancamento.descricao}</strong>
                        </td>
                        <td>{lancamento.categoriaNome || "Sem categoria"}</td>
                        <td className="text-nowrap">{formatarCompetencia(competencia)}</td>
                        <td className="text-nowrap">
                          {parcelaTipo}
                          {item.recorrente && (
                            <span className="badge text-bg-primary ms-2">Mensal</span>
                          )}
                        </td>
                        <td>
                          {lancamento.pago ? (
                            <span className="badge text-bg-success">Pago</span>
                          ) : (
                            <span className="badge text-bg-warning">Em aberto</span>
                          )}
                        </td>
                        <td className="text-end text-nowrap fw-bold text-danger">
                          {moeda(Number(lancamento.valor || 0))}
                        </td>
                        <td>
                          <div className="d-flex justify-content-end gap-2 flex-nowrap">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              title="Editar lançamento"
                              onClick={() => abrirEdicaoLancamento(lancamento)}
                            >
                              <Pencil size={15} />
                            </button>

                            {item.recorrente && item.assinaturaId && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-warning"
                                title="Cancelar próximos meses"
                                disabled={salvando}
                                onClick={() => void cancelarAssinatura(lancamento)}
                              >
                                <Ban size={15} />
                              </button>
                            )}

                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              title="Excluir lançamento"
                              disabled={salvando}
                              onClick={() => void excluirLancamento(lancamento)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border rounded-4 p-5 text-center bg-light">
              <Receipt size={38} className="text-secondary mb-3" />
              <h6 className="fw-bold">Nenhum lançamento neste mês</h6>
              <p className="text-secondary mb-3">
                Não há compras em {formatarCompetencia(mes)} para este cartão.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => abrirNovaCompra(cartaoDetalhes)}
              >
                <Plus size={17} className="me-2" /> Novo lançamento
              </button>
            </div>
          )}
        </Modal>
      )}

      {modalPagar && (
        <Modal titulo={`Pagar fatura - ${modalPagar.nome}`} fechar={() => setModalPagar(null)}>
          <form onSubmit={confirmarPagamentoFatura}>
            <div className="alert alert-light border">
              <div className="d-flex justify-content-between gap-3">
                <span className="text-secondary">
                  Competência
                </span>

                <strong>
                  {formatarCompetencia(mes)}
                </strong>
              </div>

              <div className="d-flex justify-content-between gap-3 mt-2">
                <span className="text-secondary">
                  Lançamentos em aberto
                </span>

                <strong>
                  {lancamentosFaturaAberta.length}
                </strong>
              </div>

              <div className="d-flex justify-content-between gap-3 mt-2">
                <span className="text-secondary">
                  Valor da fatura
                </span>

                <strong className="text-danger fs-5">
                  {moeda(totalFaturaAberta)}
                </strong>
              </div>
            </div>

            <label className="form-label">Conta usada no pagamento</label>
            <select
              className="form-select"
              value={contaPagamentoId}
              onChange={(e) => setContaPagamentoId(e.target.value)}
              required
            >
              <option value="">Selecione</option>
              {contas.map((conta) => (
                <option key={conta.id} value={conta.id}>
                  {conta.nome}
                </option>
              ))}
            </select>

            <button
              className="btn btn-success w-100 mt-4"
              disabled={
                salvando ||
                totalFaturaAberta <= 0 ||
                lancamentosFaturaAberta.length === 0
              }
            >
              {salvando ? "Processando..." : "Confirmar pagamento"}
            </button>
          </form>
        </Modal>
      )}
    </LayoutApp>
  );
}

function obterLancamentosFatura(
  cartaoId: string,
  lancamentos: Lancamento[],
  competencia: string,
) {
  return lancamentos.filter(
    (lancamento) => {
      const item =
        lancamento as LancamentoCartao;

      return (
        obterCartaoId(lancamento) ===
          cartaoId &&
        obterCompetenciaLancamento(
          lancamento,
        ) === competencia &&
        !Boolean(item.partePaga)
      );
    },
  );
}


function obterLancamentosFaturaAberta(
  cartaoId: string,
  lancamentos: Lancamento[],
  competencia: string,
) {
  return lancamentos.filter(
    (lancamento) => {
      const item =
        lancamento as LancamentoCartao;

      const pertenceAoCartao =
        obterCartaoId(lancamento) ===
        cartaoId;

      const pertenceACompetencia =
        obterCompetenciaLancamento(
          lancamento,
        ) === competencia;

      const estaEmAberto =
        !Boolean(lancamento.pago) &&
        normalizarTexto(
          (
            lancamento as Lancamento & {
              status?: string;
            }
          ).status,
        ) !== "pago";

      const ehRegistroPrincipal =
        !Boolean(item.partePaga);

      return (
        pertenceAoCartao &&
        pertenceACompetencia &&
        estaEmAberto &&
        ehRegistroPrincipal
      );
    },
  );
}


function obterCartaoId(lancamento: Lancamento): string {
  const item = lancamento as LancamentoCartao & {
    cartao?: { id?: string };
  };

  return item.cartaoId || item.cartao?.id || "";
}


function obterCompetenciaLancamento(lancamento: Lancamento): string {
  const item = lancamento as LancamentoCartao;
  return String(item.competencia || lancamento.data || "").slice(0, 7);
}

function normalizarTexto(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatarData(data?: string): string {
  if (!data) return "-";

  const partes = data.slice(0, 10).split("-");
  if (partes.length !== 3) return data;

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function calcularCompetenciaFatura(dataCompra: string, diaFechamento: number): string {
  const competenciaCompra = dataCompra.slice(0, 7);
  const diaCompra = Number(dataCompra.slice(8, 10)) || 1;
  const fechamento = Math.min(Math.max(Number(diaFechamento) || 1, 1), 31);

  return diaCompra > fechamento
    ? adicionarMes(competenciaCompra, 1)
    : competenciaCompra;
}

function montarDataDaCompetencia(competencia: string, dia: number): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const diaValido = Math.min(Math.max(Number(dia) || 1, 1), ultimoDia);
  return `${competencia}-${String(diaValido).padStart(2, "0")}`;
}

function adicionarMes(competencia: string, quantidade: number): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const data = new Date(ano, mes - 1 + quantidade, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

function formatarCompetencia(competencia: string): string {
  const [ano, mes] = competencia.split("-");
  return `${mes}/${ano}`;
}

function Modal({
  titulo,
  fechar,
  children,
  largura = 620,
  zIndex = 2000,
}: {
  titulo: string;
  fechar: () => void;
  children: ReactNode;
  largura?: number;
  zIndex?: number;
}) {
  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: "rgba(15,23,42,.65)", zIndex }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <div
        className="bg-white shadow-lg w-100 rounded-4 overflow-hidden"
        style={{ maxWidth: largura, maxHeight: "92vh" }}
      >
        <div className="p-4 border-bottom d-flex justify-content-between align-items-center gap-3">
          <h4 className="fw-bold mb-0">{titulo}</h4>
          <button type="button" className="btn btn-light" onClick={fechar}>
            <X size={19} />
          </button>
        </div>

        <div className="p-4 overflow-auto" style={{ maxHeight: "calc(92vh - 85px)" }}>
          {children}
        </div>
      </div>
    </div>
  );
}