const CHAVE = 'todolab:tarefas';
const PRIORIDADES = ['alta', 'media', 'baixa'];
const ENERGIAS = ['alta', 'media', 'baixa'];
const IDADE_LIMITE_TAREFA_MS = 15 * 24 * 60 * 60 * 1000;

export function temTarefasConcluidas(tarefas) {
  return tarefas.some((tarefa) => tarefa.concluida);
}

export function temDesvioDeEstimativa(tarefa) {
  return Number.isFinite(tarefa.tempoEstimado)
    && Number.isFinite(tarefa.tempoGasto)
    && tarefa.tempoGasto > tarefa.tempoEstimado;
}

export function filtrarTarefasPorEnergia(tarefas, energia = 'todas') {
  if (!['todas', ...ENERGIAS].includes(energia)) return [];
  if (energia === 'todas') return [...tarefas];
  return tarefas.filter((tarefa) => (ENERGIAS.includes(tarefa.energia) ? tarefa.energia : 'media') === energia);
}

export function filtrarOrdenarTarefas(
  tarefas,
  { busca = '', status = 'todas', ordenacao = 'data' } = {},
) {
  const termo = limparTitulo(busca).toLocaleLowerCase('pt-BR');
  const prioridadeOrdem = { alta: 0, media: 1, baixa: 2 };

  return tarefas
    .filter((tarefa) => {
      const correspondeBusca = tarefa.titulo.toLocaleLowerCase('pt-BR').includes(termo);
      const correspondeStatus = status === 'ativas'
        ? !tarefa.concluida
        : status === 'concluidas'
          ? tarefa.concluida
          : true;
      return correspondeBusca && correspondeStatus;
    })
    .sort((a, b) => {
      if (ordenacao === 'prioridade') {
        return (prioridadeOrdem[a.prioridade] ?? 1) - (prioridadeOrdem[b.prioridade] ?? 1);
      }
      if (!a.prazo) return b.prazo ? 1 : 0;
      if (!b.prazo) return -1;
      return a.prazo.localeCompare(b.prazo);
    });
}

export function calcularEstatisticas(tarefas) {
  const total = tarefas.length;
  const concluidas = tarefas.filter((tarefa) => tarefa.concluida).length;

  return {
    total,
    pendentes: total - concluidas,
    concluidas,
    percentualConclusao: total === 0 ? 0 : Math.round((concluidas / total) * 100),
  };
}

function criarTarefa(titulo, prioridade = 'media', prazo = null, tempoEstimado = null) {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    titulo,
    concluida: false,
    prioridade: limparPrioridade(prioridade),
    prazo,
    tempoEstimado,
    tempoGasto: 0,
    energia: 'media',
    atualizadaEm: new Date().toISOString(),
  };
}

function tempoValido(tempo) {
  return typeof tempo === 'number' && Number.isFinite(tempo) && tempo >= 0;
}

function limparTitulo(titulo) {
  return typeof titulo === 'string' ? titulo.trim().replace(/\s+/g, ' ') : '';
}

function limparPrioridade(prioridade) {
  return PRIORIDADES.includes(prioridade) ? prioridade : 'media';
}

function limparPrazo(prazo) {
  if (typeof prazo !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(prazo)) return null;
  const [ano, mes, dia] = prazo.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));

  if (
    data.getUTCFullYear() !== ano
    || data.getUTCMonth() !== mes - 1
    || data.getUTCDate() !== dia
  ) {
    return null;
  }

  return prazo;
}

function limparHorario(horario) {
  if (typeof horario !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(horario)) return null;
  return horario;
}

function limparDataHora(dataHora) {
  if (typeof dataHora !== 'string' || !Number.isFinite(Date.parse(dataHora))) return null;
  return new Date(dataHora).toISOString();
}

function normalizarTarefa(tarefa) {
  const {
    criadaEm,
    horario,
    arquivadaEm,
    concluidaEm,
    energiaAoConcluir,
    prioridadeAoConcluir,
    ...dados
  } = tarefa;
  const atualizadaEm = limparDataHora(tarefa.atualizadaEm)
    || limparDataHora(criadaEm)
    || new Date().toISOString();
  const dataArquivamento = limparDataHora(arquivadaEm);
  const dataConclusao = tarefa.concluida ? limparDataHora(concluidaEm) : null;
  return {
    ...dados,
    titulo: limparTitulo(tarefa.titulo),
    prioridade: limparPrioridade(tarefa.prioridade),
    prazo: limparPrazo(tarefa.prazo),
    tempoEstimado: tempoValido(tarefa.tempoEstimado) ? tarefa.tempoEstimado : null,
    tempoGasto: tempoValido(tarefa.tempoGasto) ? tarefa.tempoGasto : 0,
    energia: ENERGIAS.includes(tarefa.energia) ? tarefa.energia : 'media',
    atualizadaEm,
    ...(limparHorario(horario) ? { horario: limparHorario(horario) } : {}),
    ...(dataArquivamento ? { arquivadaEm: dataArquivamento } : {}),
    ...(dataConclusao ? { concluidaEm: dataConclusao } : {}),
    ...(dataConclusao && ENERGIAS.includes(energiaAoConcluir) ? { energiaAoConcluir } : {}),
    ...(dataConclusao && PRIORIDADES.includes(prioridadeAoConcluir)
      ? { prioridadeAoConcluir }
      : {}),
  };
}

export class TodoStore {
  constructor(armazenamento = globalThis.localStorage) {
    this.armazenamento = armazenamento;
    this.tarefas = this.carregar();
    const tarefasNormalizadas = this.tarefas.map(normalizarTarefa);

    if (tarefasNormalizadas.some((tarefa, indice) => (
      tarefa.titulo !== this.tarefas[indice].titulo
      || tarefa.prioridade !== this.tarefas[indice].prioridade
      || tarefa.prazo !== this.tarefas[indice].prazo
      || tarefa.tempoEstimado !== this.tarefas[indice].tempoEstimado
      || tarefa.tempoGasto !== this.tarefas[indice].tempoGasto
      || tarefa.horario !== this.tarefas[indice].horario
      || tarefa.energia !== this.tarefas[indice].energia
      || tarefa.atualizadaEm !== this.tarefas[indice].atualizadaEm
      || tarefa.arquivadaEm !== this.tarefas[indice].arquivadaEm
      || tarefa.concluidaEm !== this.tarefas[indice].concluidaEm
      || tarefa.energiaAoConcluir !== this.tarefas[indice].energiaAoConcluir
      || tarefa.prioridadeAoConcluir !== this.tarefas[indice].prioridadeAoConcluir
      || Object.hasOwn(this.tarefas[indice], 'criadaEm')
    ))) {
      this.tarefas = tarefasNormalizadas;
      this.salvar();
    }
  }

  carregar() {
    if (!this.armazenamento) return [];
    const bruto = this.armazenamento.getItem(CHAVE);
    if (!bruto) return [];
    return JSON.parse(bruto);
  }

  salvar() {
    if (!this.armazenamento) return;
    this.tarefas = this.tarefas.map(normalizarTarefa);
    this.armazenamento.setItem(CHAVE, JSON.stringify(this.tarefas));
  }

  listar() {
    return [...this.tarefas];
  }

  recarregar() {
    this.tarefas = this.carregar().map(normalizarTarefa);
    return this.listar();
  }

  exportar() {
    return JSON.stringify(this.tarefas, null, 2);
  }

  importar(conteudo) {
    if (typeof conteudo !== 'string') {
      throw new Error('O conteúdo do arquivo deve ser texto JSON.');
    }

    let tarefasImportadas;
    try {
      tarefasImportadas = JSON.parse(conteudo);
    } catch {
      throw new Error('O arquivo está corrompido ou não contém um JSON válido.');
    }

    if (!Array.isArray(tarefasImportadas)) {
      throw new Error('O arquivo JSON deve conter uma lista de tarefas.');
    }

    const ids = new Set();
    const tarefasValidadas = tarefasImportadas.map((tarefa, indice) => {
      if (!tarefa || typeof tarefa !== 'object' || Array.isArray(tarefa)) {
        throw new Error(`A tarefa na posição ${indice + 1} é inválida.`);
      }

      if (typeof tarefa.id !== 'string' || !tarefa.id.trim()) {
        throw new Error(`A tarefa na posição ${indice + 1} não possui um identificador válido.`);
      }
      if (ids.has(tarefa.id)) {
        throw new Error(`O identificador da tarefa na posição ${indice + 1} está duplicado.`);
      }
      if (typeof tarefa.titulo !== 'string' || !limparTitulo(tarefa.titulo)) {
        throw new Error(`A tarefa na posição ${indice + 1} não possui um título válido.`);
      }
      if (typeof tarefa.concluida !== 'boolean') {
        throw new Error(`O status da tarefa na posição ${indice + 1} é inválido.`);
      }
      if (tarefa.prioridade !== undefined && !PRIORIDADES.includes(tarefa.prioridade)) {
        throw new Error(`A prioridade da tarefa na posição ${indice + 1} é inválida.`);
      }
      if (
        tarefa.prazo !== undefined
        && tarefa.prazo !== null
        && limparPrazo(tarefa.prazo) !== tarefa.prazo
      ) {
        throw new Error(`O prazo da tarefa na posição ${indice + 1} é inválido.`);
      }
      if (
        tarefa.tempoEstimado !== undefined
        && tarefa.tempoEstimado !== null
        && !tempoValido(tarefa.tempoEstimado)
      ) {
        throw new Error(`O tempo estimado da tarefa na posição ${indice + 1} é inválido.`);
      }
      if (tarefa.horario !== undefined && limparHorario(tarefa.horario) !== tarefa.horario) {
        throw new Error(`O horário da tarefa na posição ${indice + 1} é inválido.`);
      }
      if (tarefa.energia !== undefined && !ENERGIAS.includes(tarefa.energia)) {
        throw new Error(`O nível de energia da tarefa na posição ${indice + 1} é inválido.`);
      }
      if (
        tarefa.atualizadaEm !== undefined
        && limparDataHora(tarefa.atualizadaEm) !== tarefa.atualizadaEm
      ) {
        throw new Error(`A data de atualização da tarefa na posição ${indice + 1} é inválida.`);
      }
      if (
        tarefa.concluidaEm !== undefined
        && limparDataHora(tarefa.concluidaEm) !== tarefa.concluidaEm
      ) {
        throw new Error(`A data de conclusão da tarefa na posição ${indice + 1} é inválida.`);
      }
      if (
        tarefa.energiaAoConcluir !== undefined
        && !ENERGIAS.includes(tarefa.energiaAoConcluir)
      ) {
        throw new Error(`A energia na conclusão da tarefa na posição ${indice + 1} é inválida.`);
      }
      if (
        tarefa.prioridadeAoConcluir !== undefined
        && !PRIORIDADES.includes(tarefa.prioridadeAoConcluir)
      ) {
        throw new Error(`A prioridade na conclusão da tarefa na posição ${indice + 1} é inválida.`);
      }
      if (
        tarefa.arquivadaEm !== undefined
        && limparDataHora(tarefa.arquivadaEm) !== tarefa.arquivadaEm
      ) {
        throw new Error(`A data de arquivamento da tarefa na posição ${indice + 1} é inválida.`);
      }
      if (tarefa.tempoGasto !== undefined && !tempoValido(tarefa.tempoGasto)) {
        throw new Error(`O tempo gasto da tarefa na posição ${indice + 1} é inválido.`);
      }

      ids.add(tarefa.id);
      return normalizarTarefa(tarefa);
    });

    this.tarefas = tarefasValidadas;
    this.salvar();
    return this.listar();
  }

  estatisticas() {
    return calcularEstatisticas(this.tarefas.filter((tarefa) => !tarefa.arquivadaEm));
  }

  adicionar(titulo) {
    return this.adicionarComPrioridade(titulo, 'media');
  }

  adicionarComPrioridade(titulo, prioridade) {
    const tituloLimpo = limparTitulo(titulo);
    if (!tituloLimpo) return null;
    const tarefa = criarTarefa(tituloLimpo, prioridade);
    this.tarefas.push(tarefa);
    this.salvar();
    return tarefa;
  }

  adicionarComPrioridadeEPrazo(titulo, prioridade, prazo) {
    const tituloLimpo = limparTitulo(titulo);
    const prazoLimpo = limparPrazo(prazo);
    if (!tituloLimpo || !prazoLimpo) return null;
    const tarefa = criarTarefa(tituloLimpo, prioridade, prazoLimpo);
    this.tarefas.push(tarefa);
    this.salvar();
    return tarefa;
  }

  adicionarComEstimativa(titulo, prioridade, prazo, tempoEstimado = null) {
    const tituloLimpo = limparTitulo(titulo);
    const prazoLimpo = limparPrazo(prazo);
    if (
      !tituloLimpo
      || !prazoLimpo
      || (tempoEstimado !== null && !tempoValido(tempoEstimado))
    ) {
      return null;
    }

    const tarefa = criarTarefa(tituloLimpo, prioridade, prazoLimpo, tempoEstimado);
    this.tarefas.push(tarefa);
    this.salvar();
    return tarefa;
  }

  adicionarComHorario(titulo, prioridade, prazo, horario, tempoEstimado = null) {
    const tituloLimpo = limparTitulo(titulo);
    const prazoLimpo = prazo ? limparPrazo(prazo) : null;
    const horarioLimpo = horario ? limparHorario(horario) : null;
    if (
      !tituloLimpo
      || (prazo && !prazoLimpo)
      || (horario && !horarioLimpo)
      || (tempoEstimado !== null && !tempoValido(tempoEstimado))
    ) {
      return null;
    }

    const tarefa = criarTarefa(tituloLimpo, prioridade, prazoLimpo, tempoEstimado);
    if (horarioLimpo) tarefa.horario = horarioLimpo;
    this.tarefas.push(tarefa);
    this.salvar();
    return tarefa;
  }

  adicionarSubtarefas(idTarefaPrincipal, titulos) {
    const tarefaPrincipal = this.tarefas.find((tarefa) => tarefa.id === idTarefaPrincipal);
    if (!tarefaPrincipal) return [];
    if (!Array.isArray(titulos) || titulos.length === 0) {
      throw new Error('A lista de subtarefas deve conter pelo menos uma tarefa.');
    }

    const titulosLimpos = titulos.map(limparTitulo);
    if (titulosLimpos.some((titulo) => !titulo)) {
      throw new Error('Cada subtarefa precisa ter um título válido.');
    }

    const subtarefas = titulosLimpos.map((titulo) => ({
      ...criarTarefa(titulo, tarefaPrincipal.prioridade),
      parentId: tarefaPrincipal.id,
    }));
    tarefaPrincipal.atualizadaEm = new Date().toISOString();
    this.tarefas.push(...subtarefas);
    this.salvar();
    return subtarefas;
  }

  adicionarSubtarefasComDetalhes(
    idTarefaPrincipal,
    titulos,
    { prazo, energia, tempoEstimado } = {},
  ) {
    const tarefaPrincipal = this.tarefas.find((tarefa) => tarefa.id === idTarefaPrincipal);
    if (!tarefaPrincipal) return [];

    const prazoLimpo = limparPrazo(prazo);
    if (
      !prazoLimpo
      || !ENERGIAS.includes(energia)
      || !tempoValido(tempoEstimado)
    ) {
      throw new Error('Prazo, energia e estimativa válidos são obrigatórios para as subtarefas.');
    }

    const subtarefas = this.adicionarSubtarefas(idTarefaPrincipal, titulos);
    if (subtarefas.length === 0) return [];

    const estimativaPorTarefa = tempoEstimado / subtarefas.length;
    const prioridade = tarefaPrincipal.prioridade;
    const indicePorId = new Map(subtarefas.map((tarefa, indice) => [tarefa.id, indice]));
    this.tarefas = this.tarefas.map((tarefa) => {
      const indice = indicePorId.get(tarefa.id);
      if (indice === undefined) return tarefa;
      return {
        ...tarefa,
        prioridade,
        energia,
        prazo: prazoLimpo,
        tempoEstimado: indice === subtarefas.length - 1
          ? tempoEstimado - (estimativaPorTarefa * (subtarefas.length - 1))
          : estimativaPorTarefa,
      };
    });
    this.salvar();
    return this.tarefas.filter((tarefa) => indicePorId.has(tarefa.id));
  }

  alternar(id) {
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return;
    tarefa.concluida = !tarefa.concluida;
    tarefa.atualizadaEm = new Date().toISOString();
    if (tarefa.concluida) {
      tarefa.concluidaEm = tarefa.atualizadaEm;
      tarefa.energiaAoConcluir = tarefa.energia;
      tarefa.prioridadeAoConcluir = tarefa.prioridade;
    } else {
      delete tarefa.concluidaEm;
      delete tarefa.energiaAoConcluir;
      delete tarefa.prioridadeAoConcluir;
    }
    this.salvar();
  }

  alternarTodas() {
    const tarefasAtivas = this.tarefas.filter((tarefa) => !tarefa.arquivadaEm);
    if (tarefasAtivas.length === 0) return;
    const concluirTodas = !tarefasAtivas.every((tarefa) => tarefa.concluida);
    const atualizadaEm = new Date().toISOString();
    this.tarefas = this.tarefas.map((tarefa) => {
      if (tarefa.arquivadaEm) return tarefa;
      if (concluirTodas) {
        if (tarefa.concluida) return { ...tarefa, atualizadaEm };
        return {
          ...tarefa,
          concluida: true,
          concluidaEm: atualizadaEm,
          energiaAoConcluir: tarefa.energia,
          prioridadeAoConcluir: tarefa.prioridade,
          atualizadaEm,
        };
      }
      const {
        concluidaEm,
        energiaAoConcluir,
        prioridadeAoConcluir,
        ...dados
      } = tarefa;
      return { ...dados, concluida: false, atualizadaEm };
    });
    this.salvar();
  }

  editar(id, titulo) {
    const tituloLimpo = limparTitulo(titulo);
    if (!tituloLimpo) return;
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return;
    tarefa.titulo = tituloLimpo;
    tarefa.atualizadaEm = new Date().toISOString();
    this.salvar();
  }

  editarDetalhes(id, titulo, prioridade, prazo) {
    const tituloLimpo = limparTitulo(titulo);
    const prazoLimpo = limparPrazo(prazo);
    if (!tituloLimpo || !PRIORIDADES.includes(prioridade) || !prazoLimpo) return false;

    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return false;

    tarefa.titulo = tituloLimpo;
    tarefa.prioridade = prioridade;
    tarefa.prazo = prazoLimpo;
    tarefa.atualizadaEm = new Date().toISOString();
    this.salvar();
    return true;
  }

  editarDetalhesComTempoGasto(id, titulo, prioridade, prazo, tempoGasto) {
    const tituloLimpo = limparTitulo(titulo);
    const prazoLimpo = limparPrazo(prazo);
    if (
      !tituloLimpo
      || !PRIORIDADES.includes(prioridade)
      || !prazoLimpo
      || !tempoValido(tempoGasto)
    ) {
      return false;
    }

    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return false;

    tarefa.titulo = tituloLimpo;
    tarefa.prioridade = prioridade;
    tarefa.prazo = prazoLimpo;
    tarefa.tempoGasto = tempoGasto;
    tarefa.atualizadaEm = new Date().toISOString();
    this.salvar();
    return true;
  }

  editarTarefaComTodosOsDetalhes(
    id,
    titulo,
    prioridade,
    energia,
    prazo,
    tempoEstimado,
    tempoGasto,
  ) {
    const tituloLimpo = limparTitulo(titulo);
    const prazoLimpo = limparPrazo(prazo);
    if (
      !tituloLimpo
      || !PRIORIDADES.includes(prioridade)
      || !ENERGIAS.includes(energia)
      || !prazoLimpo
      || !tempoValido(tempoEstimado)
      || !tempoValido(tempoGasto)
    ) {
      return false;
    }

    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return false;

    tarefa.titulo = tituloLimpo;
    tarefa.prioridade = prioridade;
    tarefa.energia = energia;
    tarefa.prazo = prazoLimpo;
    tarefa.tempoEstimado = tempoEstimado;
    tarefa.tempoGasto = tempoGasto;
    tarefa.atualizadaEm = new Date().toISOString();
    this.salvar();
    return true;
  }

  definirEnergia(id, energia, agora = new Date()) {
    if (!ENERGIAS.includes(energia) || !(agora instanceof Date) || !Number.isFinite(agora.getTime())) {
      return false;
    }
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa || tarefa.arquivadaEm) return false;
    tarefa.energia = energia;
    tarefa.atualizadaEm = agora.toISOString();
    this.salvar();
    return true;
  }

  definirPrazo(id, prazo) {
    const prazoLimpo = prazo === null || prazo === '' ? null : limparPrazo(prazo);
    if (prazo !== null && prazo !== '' && !prazoLimpo) return false;
    const tarefa = this.tarefas.find((item) => item.id === id && !item.arquivadaEm);
    if (!tarefa) return false;
    tarefa.prazo = prazoLimpo;
    tarefa.atualizadaEm = new Date().toISOString();
    this.salvar();
    return true;
  }

  registrarInteracao(id, agora = new Date()) {
    if (!(agora instanceof Date) || !Number.isFinite(agora.getTime())) return false;
    const tarefa = this.tarefas.find((item) => item.id === id && !item.arquivadaEm);
    if (!tarefa) return false;
    tarefa.atualizadaEm = agora.toISOString();
    this.salvar();
    return true;
  }

  arquivarTarefasAntigas(agora = new Date()) {
    if (!(agora instanceof Date) || !Number.isFinite(agora.getTime())) {
      throw new Error('A data de referência para arquivamento é inválida.');
    }
    const limite = agora.getTime() - IDADE_LIMITE_TAREFA_MS;
    const dataArquivamento = agora.toISOString();
    const antigas = this.tarefas.filter((tarefa) => (
      !tarefa.arquivadaEm
      && Date.parse(tarefa.atualizadaEm) < limite
    ));
    if (antigas.length === 0) return [];

    for (const tarefa of antigas) tarefa.arquivadaEm = dataArquivamento;
    this.salvar();
    return antigas;
  }

  listarArquivadas() {
    return this.tarefas.filter((tarefa) => tarefa.arquivadaEm);
  }

  reativarArquivada(id, agora = new Date()) {
    if (!(agora instanceof Date) || !Number.isFinite(agora.getTime())) return false;
    const tarefa = this.tarefas.find((item) => item.id === id && item.arquivadaEm);
    if (!tarefa) return false;
    delete tarefa.arquivadaEm;
    tarefa.atualizadaEm = agora.toISOString();
    this.salvar();
    return true;
  }

  descartarArquivada(id) {
    const indice = this.tarefas.findIndex((tarefa) => tarefa.id === id && tarefa.arquivadaEm);
    if (indice === -1) return false;
    this.tarefas.splice(indice, 1);
    this.salvar();
    return true;
  }

  remover(id) {
    const indice = this.tarefas.findIndex((tarefa) => tarefa.id === id);
    if (indice === -1) return;
    this.tarefas.splice(indice, 1);
    this.salvar();
  }

  limparConcluidas() {
    const quantidadeRemovida = this.tarefas.filter(
      (tarefa) => !tarefa.arquivadaEm && tarefa.concluida,
    ).length;
    if (quantidadeRemovida === 0) return 0;

    this.tarefas = this.tarefas.filter((tarefa) => tarefa.arquivadaEm || !tarefa.concluida);
    this.salvar();
    return quantidadeRemovida;
  }
}
