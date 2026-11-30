const ERRO_COPILOTO = 'Não foi possível usar o Co-Piloto agora. Você ainda pode salvar a tarefa manualmente.';
const ERRO_RETROSPECTIVA = 'Não foi possível gerar a retrospectiva. Verifique a conexão e tente novamente.';
const PRIORIDADES = ['alta', 'media', 'baixa'];

export function interpretarEntradaNatural(entrada, agora = new Date()) {
  if (typeof entrada !== 'string') {
    return { titulo: '', prazo: null, horario: null, prioridade: null };
  }

  let restante = entrada.trim();
  let prazo = null;
  let horario = null;

  const dataRelativa = /\bamanh[ãa]\b/i;
  if (dataRelativa.test(restante) && agora instanceof Date && Number.isFinite(agora.getTime())) {
    const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
    prazo = [
      amanha.getFullYear(),
      String(amanha.getMonth() + 1).padStart(2, '0'),
      String(amanha.getDate()).padStart(2, '0'),
    ].join('-');
    restante = restante.replace(dataRelativa, ' ');
  }

  const correspondenciaHorario = restante.match(
    /\b(?:às?\s*)?(\d{1,2})(?::([0-5]\d)|h(?:(\d{2}))?)(?![\d\p{L}])/iu,
  );
  if (correspondenciaHorario) {
    const hora = Number(correspondenciaHorario[1]);
    const minuto = Number(correspondenciaHorario[2] ?? correspondenciaHorario[3] ?? 0);
    if (hora >= 0 && hora <= 23) {
      horario = `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
      restante = restante.replace(correspondenciaHorario[0], ' ');
    }
  }

  const urgente = /\burgente\b/i.test(restante);
  restante = restante.replace(/\b(?:urgente|urg[eê]ncia)\b/gi, ' ');
  const titulo = restante
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/^[,.;!?]+|[,.;!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    titulo,
    prazo,
    horario,
    prioridade: urgente ? 'alta' : null,
  };
}

export function decomporTarefaLocal(titulo) {
  if (typeof titulo !== 'string' || !titulo.trim()) {
    throw new Error('Informe uma descrição antes de gerar subtarefas.');
  }

  const tarefa = titulo.trim().replace(/\s+/g, ' ');
  return {
    subtarefas: [
      `Definir o resultado esperado para: ${tarefa}`,
      `Preparar os recursos necessários para: ${tarefa}`,
      `Executar: ${tarefa}`,
      `Revisar e validar o resultado de: ${tarefa}`,
    ],
  };
}

export function sugerirTempoEPrioridadeLocal(titulo) {
  if (typeof titulo !== 'string' || !titulo.trim()) {
    throw new Error('Informe uma descrição antes de pedir uma sugestão.');
  }

  const texto = titulo.trim().toLocaleLowerCase('pt-BR');
  const palavras = new Set(texto.match(/[\p{L}\p{N}]+/gu) ?? []);
  const prioridadeAlta = ['urgente', 'crítico', 'crítica', 'imediato', 'imediata', 'bloqueio']
    .some((palavra) => palavras.has(palavra));
  const prioridadeBaixa = palavras.has('opcional')
    || (palavras.has('pressa') && texto.includes('sem pressa'))
    || texto.includes('quando possível')
    || texto.includes('baixa prioridade');
  const prioridade = prioridadeAlta
    ? 'alta'
    : prioridadeBaixa
      ? 'baixa'
      : 'media';
  const tarefaCurta = ['enviar', 'responder', 'confirmar', 'agendar', 'ligar', 'revisar', 'corrigir']
    .some((palavra) => palavras.has(palavra));
  const tarefaComplexa = [
    'planejar',
    'pesquisar',
    'desenvolver',
    'implementar',
    'documentar',
    'organizar',
    'preparar',
    'elaborar',
    'analisar',
    'projeto',
    'relatório',
  ].some((palavra) => palavras.has(palavra));
  const quantidadePalavras = palavras.size;
  const tempoEstimado = tarefaCurta
    ? 0.5
    : tarefaComplexa
      ? (quantidadePalavras >= 7 ? 3 : 2)
      : 1;

  return { tempoEstimado, prioridade };
}

export async function consultarCopiloto(acao, titulo, {
  endpoint = globalThis.TODOLAB_COPILOT_ENDPOINT,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10000,
} = {}) {
  if (!['decompor', 'sugerir'].includes(acao)) {
    throw new Error('Ação do Co-Piloto inválida.');
  }
  if (typeof titulo !== 'string' || !titulo.trim()) {
    throw new Error('Informe um título para usar o Co-Piloto.');
  }
  if (typeof endpoint !== 'string' || !endpoint.trim() || typeof fetchImpl !== 'function') {
    throw new Error(ERRO_COPILOTO);
  }

  const controlador = typeof AbortController === 'function' ? new AbortController() : null;
  let temporizador;
  try {
    const dados = await Promise.race([
      (async () => {
        const resposta = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ acao, titulo: titulo.trim() }),
          ...(controlador ? { signal: controlador.signal } : {}),
        });
        if (!resposta?.ok) throw new Error('resposta inválida');
        return resposta.json();
      })(),
      new Promise((_, rejeitar) => {
        temporizador = setTimeout(() => {
          controlador?.abort();
          rejeitar(new Error('timeout'));
        }, timeoutMs);
      }),
    ]);
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
      throw new Error('resposta inválida');
    }

    if (acao === 'decompor') {
      if (
        !Array.isArray(dados.subtarefas)
        || dados.subtarefas.length === 0
        || dados.subtarefas.some((subtarefa) => (
          typeof subtarefa !== 'string' || !subtarefa.trim()
        ))
      ) {
        throw new Error('resposta inválida');
      }
      return { subtarefas: dados.subtarefas.map((subtarefa) => subtarefa.trim()) };
    }

    if (
      !Number.isFinite(dados.tempoEstimado)
      || dados.tempoEstimado < 0
      || !PRIORIDADES.includes(dados.prioridade)
    ) {
      throw new Error('resposta inválida');
    }
    return { tempoEstimado: dados.tempoEstimado, prioridade: dados.prioridade };
  } catch {
    throw new Error(ERRO_COPILOTO);
  } finally {
    clearTimeout(temporizador);
  }
}

export async function consultarRetrospectiva(historico, {
  endpoint = globalThis.TODOLAB_COPILOT_ENDPOINT,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10000,
} = {}) {
  if (
    !historico
    || !['dia', 'semana'].includes(historico.periodo)
    || !Array.isArray(historico.tarefas)
    || typeof historico.inicio !== 'string'
    || typeof historico.fim !== 'string'
  ) {
    throw new Error('O histórico da retrospectiva é inválido.');
  }
  if (typeof endpoint !== 'string' || !endpoint.trim() || typeof fetchImpl !== 'function') {
    throw new Error(ERRO_RETROSPECTIVA);
  }

  const controlador = typeof AbortController === 'function' ? new AbortController() : null;
  let temporizador;
  try {
    const dados = await Promise.race([
      (async () => {
        const resposta = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            acao: 'retrospectiva',
            periodo: historico.periodo,
            inicio: historico.inicio,
            fim: historico.fim,
            tarefas: historico.tarefas,
          }),
          ...(controlador ? { signal: controlador.signal } : {}),
        });
        if (!resposta?.ok) throw new Error('resposta inválida');
        return resposta.json();
      })(),
      new Promise((_, rejeitar) => {
        temporizador = setTimeout(() => {
          controlador?.abort();
          rejeitar(new Error('timeout'));
        }, timeoutMs);
      }),
    ]);

    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
      throw new Error('resposta inválida');
    }
    if (typeof dados.relatorio !== 'string' || !dados.relatorio.trim()) {
      throw new Error('resposta inválida');
    }
    return dados.relatorio.trim();
  } catch {
    throw new Error(ERRO_RETROSPECTIVA);
  } finally {
    clearTimeout(temporizador);
  }
}
