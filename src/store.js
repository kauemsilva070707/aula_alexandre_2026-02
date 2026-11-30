const CHAVE = 'todolab:tarefas';
const PRIORIDADES = ['alta', 'media', 'baixa'];

export function temTarefasConcluidas(tarefas) {
  return tarefas.some((tarefa) => tarefa.concluida);
}

export function temDesvioDeEstimativa(tarefa) {
  return Number.isFinite(tarefa.tempoEstimado)
    && Number.isFinite(tarefa.tempoGasto)
    && tarefa.tempoGasto > tarefa.tempoEstimado;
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

function normalizarTarefa(tarefa) {
  const { criadaEm, horario, ...dados } = tarefa;
  return {
    ...dados,
    titulo: limparTitulo(tarefa.titulo),
    prioridade: limparPrioridade(tarefa.prioridade),
    prazo: limparPrazo(tarefa.prazo),
    tempoEstimado: tempoValido(tarefa.tempoEstimado) ? tarefa.tempoEstimado : null,
    tempoGasto: tempoValido(tarefa.tempoGasto) ? tarefa.tempoGasto : 0,
    ...(limparHorario(horario) ? { horario: limparHorario(horario) } : {}),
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
    return calcularEstatisticas(this.tarefas);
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
    this.tarefas.push(...subtarefas);
    this.salvar();
    return subtarefas;
  }

  alternar(id) {
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return;
    tarefa.concluida = !tarefa.concluida;
    this.salvar();
  }

  alternarTodas() {
    if (this.tarefas.length === 0) return;
    const concluirTodas = !this.tarefas.every((tarefa) => tarefa.concluida);
    this.tarefas = this.tarefas.map((tarefa) => ({
      ...tarefa,
      concluida: concluirTodas,
    }));
    this.salvar();
  }

  editar(id, titulo) {
    const tituloLimpo = limparTitulo(titulo);
    if (!tituloLimpo) return;
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return;
    tarefa.titulo = tituloLimpo;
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
    const quantidadeRemovida = this.tarefas.length
      - this.tarefas.filter((tarefa) => !tarefa.concluida).length;
    if (quantidadeRemovida === 0) return 0;

    this.tarefas = this.tarefas.filter((tarefa) => !tarefa.concluida);
    this.salvar();
    return quantidadeRemovida;
  }
}
