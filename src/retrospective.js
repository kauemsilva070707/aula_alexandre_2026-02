const ENERGIAS = ['alta', 'media', 'baixa'];
const PRIORIDADES = ['alta', 'media', 'baixa'];

export const MIN_TAREFAS_RETROSPECTIVA = 2;

function calcularIntervalo(periodo, agora) {
  if (!(agora instanceof Date) || !Number.isFinite(agora.getTime())) {
    throw new Error('A data de referência da retrospectiva é inválida.');
  }
  if (!['dia', 'semana'].includes(periodo)) {
    throw new Error('Selecione um período diário ou semanal.');
  }

  const inicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  if (periodo === 'semana') {
    const diasDesdeSegunda = (inicio.getDay() + 6) % 7;
    inicio.setDate(inicio.getDate() - diasDesdeSegunda);
  }
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + (periodo === 'dia' ? 1 : 7));
  return { inicio, fim };
}

export function montarHistoricoRetrospectiva(tarefas, periodo, agora = new Date()) {
  if (!Array.isArray(tarefas)) {
    throw new TypeError('O histórico de tarefas precisa ser uma lista.');
  }

  const { inicio, fim } = calcularIntervalo(periodo, agora);
  const historico = tarefas.flatMap((tarefa) => {
    if (
      !tarefa
      || tarefa.concluida !== true
      || typeof tarefa.titulo !== 'string'
      || !tarefa.titulo.trim()
      || typeof tarefa.concluidaEm !== 'string'
      || !Number.isFinite(Date.parse(tarefa.concluidaEm))
    ) {
      return [];
    }

    const instanteConclusao = Date.parse(tarefa.concluidaEm);
    if (instanteConclusao < inicio.getTime() || instanteConclusao >= fim.getTime()) return [];

    const energia = ENERGIAS.includes(tarefa.energiaAoConcluir)
      ? tarefa.energiaAoConcluir
      : tarefa.energia;
    if (!ENERGIAS.includes(energia)) return [];
    const prioridade = PRIORIDADES.includes(tarefa.prioridadeAoConcluir)
      ? tarefa.prioridadeAoConcluir
      : PRIORIDADES.includes(tarefa.prioridade)
        ? tarefa.prioridade
        : 'media';

    return [{
      titulo: tarefa.titulo.trim(),
      concluidaEm: new Date(instanteConclusao).toISOString(),
      prioridade,
      energia,
      tempoGasto: Number.isFinite(tarefa.tempoGasto) && tarefa.tempoGasto >= 0
        ? tarefa.tempoGasto
        : null,
    }];
  });

  return {
    periodo,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    tarefas: historico,
  };
}

export function temDadosSuficientesParaRetrospectiva(historico) {
  return Array.isArray(historico?.tarefas)
    && historico.tarefas.length >= MIN_TAREFAS_RETROSPECTIVA;
}

export function gerarRetrospectivaLocal(historico) {
  if (!temDadosSuficientesParaRetrospectiva(historico)) {
    throw new Error('São necessárias pelo menos 2 tarefas para gerar a retrospectiva local.');
  }

  const quantidades = (campo) => Object.fromEntries(
    ['alta', 'media', 'baixa'].map((nivel) => [
      nivel,
      historico.tarefas.filter((tarefa) => tarefa[campo] === nivel).length,
    ]),
  );
  const prioridades = quantidades('prioridade');
  const energias = quantidades('energia');
  const rotulos = { alta: 'alta', media: 'média', baixa: 'baixa' };
  const distribuicao = (contagens) => (
    ['alta', 'media', 'baixa']
      .map((nivel) => `${rotulos[nivel]} ${contagens[nivel]}`)
      .join(', ')
  );
  const tarefasDeAltaEnergia = historico.tarefas.filter((tarefa) => tarefa.energia === 'alta');
  const conclusoesPorFaixa = { manhã: 0, tarde: 0, noite: 0, madrugada: 0 };
  for (const tarefa of tarefasDeAltaEnergia) {
    const hora = new Date(tarefa.concluidaEm).getHours();
    const faixa = hora >= 6 && hora < 12
      ? 'manhã'
      : hora >= 12 && hora < 18
        ? 'tarde'
        : hora >= 18 && hora < 22
          ? 'noite'
          : 'madrugada';
    conclusoesPorFaixa[faixa] += 1;
  }

  let observacao;
  let sugestao;
  if (tarefasDeAltaEnergia.length === 0) {
    observacao = 'Nenhuma tarefa de alta energia foi concluída neste período.';
    sugestao = 'Continue registrando tarefas de diferentes níveis de energia para comparar seus horários.';
  } else if (tarefasDeAltaEnergia.length === 1) {
    const faixa = Object.keys(conclusoesPorFaixa)
      .find((item) => conclusoesPorFaixa[item] > 0);
    observacao = `A única tarefa de alta energia foi concluída durante a ${faixa}.`;
    sugestao = 'Um registro isolado não confirma um padrão; compare esse horário em períodos futuros.';
  } else {
    const faixaMaisComum = Object.keys(conclusoesPorFaixa)
      .sort((a, b) => conclusoesPorFaixa[b] - conclusoesPorFaixa[a])[0];
    const quantidadeNaFaixa = conclusoesPorFaixa[faixaMaisComum];
    if (quantidadeNaFaixa > tarefasDeAltaEnergia.length / 2) {
      observacao = `${quantidadeNaFaixa} de ${tarefasDeAltaEnergia.length} tarefas de alta energia foram concluídas durante a ${faixaMaisComum}.`;
      sugestao = `Teste reservar a ${faixaMaisComum} para tarefas que exigem mais foco e agrupar tarefas de baixa energia em blocos mais curtos.`;
    } else {
      observacao = 'As tarefas de alta energia ficaram distribuídas em diferentes horários; ainda não há uma faixa predominante.';
      sugestao = 'Continue observando seus horários antes de mudar sua rotina e encaixe tarefas de baixa energia em intervalos menores.';
    }
  }

  const total = historico.tarefas.length;
  const tarefasComTempo = historico.tarefas.filter((tarefa) => Number.isFinite(tarefa.tempoGasto));
  const resumoTempo = tarefasComTempo.length > 0
    ? ` O tempo gasto médio registrado foi de ${(tarefasComTempo.reduce((soma, tarefa) => (
      soma + tarefa.tempoGasto
    ), 0) / tarefasComTempo.length).toFixed(1)} hora(s).`
    : '';

  return `Você concluiu ${total} tarefas neste período. Importância (prioridade): ${distribuicao(prioridades)}. Energia necessária para executar: ${distribuicao(energias)}. ${observacao} Sugestão: ${sugestao}${resumoTempo}`;
}
