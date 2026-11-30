import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filtrarOrdenarTarefas,
  filtrarTarefasPorEnergia,
  TodoStore,
} from '../src/store.js';
import {
  CronometroFoco,
  DURACAO_POMODORO_SEGUNDOS,
  formatarContagemFoco,
  iniciarSomAmbiente,
} from '../src/focus.js';

function criarArmazenamento(tarefas) {
  let conteudo = JSON.stringify(tarefas);
  return {
    getItem() {
      return conteudo;
    },
    setItem(chave, valor) {
      conteudo = valor;
    },
    lerTarefas() {
      return JSON.parse(conteudo);
    },
  };
}

function criarTarefa(id, atualizadaEm, energia = 'media', concluida = false) {
  return {
    id,
    titulo: `Tarefa ${id}`,
    concluida,
    prioridade: 'media',
    prazo: null,
    energia,
    atualizadaEm,
  };
}

function criarAudioContextFake() {
  const metricas = { osciladores: 0, fontesBuffer: 0, fechamentos: 0 };
  const parametro = () => ({
    value: 0,
    setValueAtTime(valor) {
      this.value = valor;
    },
    exponentialRampToValueAtTime(valor) {
      this.value = valor;
    },
  });
  const node = () => ({
    connect() {},
    disconnect() {},
    start() {},
    stop() {},
  });
  class AudioContextFake {
    constructor() {
      this.sampleRate = 8000;
      this.currentTime = 0;
      this.destination = {};
      this.state = 'running';
    }

    async resume() {}

    async close() {
      metricas.fechamentos += 1;
    }

    createBuffer(canais, quadros) {
      return {
        duration: quadros / this.sampleRate,
        getChannelData: () => new Float32Array(quadros),
      };
    }

    createBufferSource() {
      return {
        ...node(),
        buffer: null,
        loop: false,
        start() {
          metricas.fontesBuffer += 1;
        },
      };
    }

    createBiquadFilter() {
      return { ...node(), frequency: parametro(), type: '' };
    }

    createGain() {
      return { ...node(), gain: parametro() };
    }

    createOscillator() {
      return {
        ...node(),
        frequency: parametro(),
        type: '',
        start() {
          metricas.osciladores += 1;
        },
      };
    }
  }
  return { AudioContextFake, metricas };
}

export async function executarTesteUnitarioIssue30() {
  const agora = new Date('2026-11-30T12:00:00.000Z');
  const limiteExato = new Date(agora.getTime() - (15 * 24 * 60 * 60 * 1000));
  const passouLimite = new Date(limiteExato.getTime() - 1);
  const armazenamento = criarArmazenamento([
    criarTarefa('antiga', passouLimite.toISOString(), 'baixa'),
    criarTarefa('concluida-antiga', passouLimite.toISOString(), 'media', true),
    criarTarefa('limite', limiteExato.toISOString(), 'baixa'),
    criarTarefa('recente', agora.toISOString(), 'alta'),
  ]);
  const store = new TodoStore(armazenamento);

  const filtradasPorEnergia = filtrarTarefasPorEnergia(
    filtrarOrdenarTarefas(store.listar(), { status: 'ativas', busca: 'Tarefa' }),
    'baixa',
  );
  assert.deepEqual(filtradasPorEnergia.map((tarefa) => tarefa.id), ['antiga', 'limite']);
  assert.deepEqual(filtrarTarefasPorEnergia(store.listar(), 'invalida'), []);
  assert.equal(store.definirEnergia('recente', 'baixa', agora), true);
  assert.equal(store.listar().find((tarefa) => tarefa.id === 'recente').energia, 'baixa');
  assert.equal(store.definirEnergia('recente', 'urgente', agora), false);
  assert.equal(store.definirEnergia('inexistente', 'alta', agora), false);
  const estadoAntesDeImportar = store.listar();
  for (const extra of [
    { energia: 'urgente' },
    { atualizadaEm: 'data-inválida' },
    { arquivadaEm: 'data-inválida' },
  ]) {
    assert.throws(() => store.importar(JSON.stringify([{
      id: 'importacao-invalida',
      titulo: 'Tarefa inválida',
      concluida: false,
      ...extra,
    }])));
    assert.deepEqual(store.listar(), estadoAntesDeImportar);
  }

  assert.equal(store.registrarInteracao('limite', agora), true);
  const arquivadas = store.arquivarTarefasAntigas(agora);
  assert.deepEqual(
    arquivadas.map((tarefa) => tarefa.id),
    ['antiga', 'concluida-antiga'],
  );
  assert.equal(store.listarArquivadas().length, 2);
  assert.equal(store.estatisticas().total, 2);
  assert.equal(armazenamento.lerTarefas().find((tarefa) => tarefa.id === 'antiga').arquivadaEm, agora.toISOString());
  assert.deepEqual(store.arquivarTarefasAntigas(agora), []);
  assert.throws(() => store.arquivarTarefasAntigas(new Date(Number.NaN)), /data de referência/);

  const recarregada = new TodoStore(armazenamento);
  assert.equal(recarregada.listarArquivadas()[0].id, 'antiga');
  assert.equal(recarregada.limparConcluidas(), 0);
  assert.equal(recarregada.listarArquivadas().length, 2);
  assert.equal(recarregada.reativarArquivada('inexistente', agora), false);
  assert.equal(recarregada.reativarArquivada('antiga', agora), true);
  assert.equal(recarregada.listarArquivadas().length, 0);
  assert.equal(recarregada.listar().find((tarefa) => tarefa.id === 'antiga').atualizadaEm, agora.toISOString());
  assert.equal(recarregada.descartarArquivada('antiga'), false);

  const dataDepoisDoLimite = new Date(agora.getTime() + (15 * 24 * 60 * 60 * 1000) + 1);
  recarregada.arquivarTarefasAntigas(dataDepoisDoLimite);
  assert.equal(recarregada.descartarArquivada('antiga'), true);
  assert.equal(recarregada.listar().some((tarefa) => tarefa.id === 'antiga'), false);

  const legado = new TodoStore(criarArmazenamento([{
    id: 'legada',
    titulo: 'Tarefa sem metadados novos',
    concluida: false,
  }]));
  assert.equal(legado.listar()[0].energia, 'media');
  assert.ok(Number.isFinite(Date.parse(legado.listar()[0].atualizadaEm)));
  assert.deepEqual(legado.arquivarTarefasAntigas(agora), []);

  let tempo = 0;
  const agendados = new Map();
  let proximoId = 0;
  let concluidos = 0;
  const cronometro = new CronometroFoco({
    duracaoSegundos: DURACAO_POMODORO_SEGUNDOS,
    agora: () => tempo,
    agendar: (callback) => {
      proximoId += 1;
      agendados.set(proximoId, callback);
      return proximoId;
    },
    cancelar: (id) => agendados.delete(id),
    aoConcluir: () => { concluidos += 1; },
  });
  assert.equal(cronometro.segundosRestantes, 1500);
  assert.equal(cronometro.iniciar(), true);
  assert.equal(cronometro.iniciar(), false);
  tempo = 1000;
  agendados.values().next().value();
  assert.equal(cronometro.segundosRestantes, 1499);
  assert.equal(cronometro.pausar(), true);
  assert.equal(cronometro.emAndamento, false);
  assert.equal(cronometro.segundosRestantes, 1499);
  assert.equal(cronometro.iniciar(), true);
  tempo = 1_500_000;
  agendados.values().next().value();
  assert.equal(cronometro.segundosRestantes, 0);
  assert.equal(cronometro.emAndamento, false);
  assert.equal(concluidos, 1);
  assert.equal(cronometro.iniciar(), false);
  cronometro.reiniciar();
  assert.equal(cronometro.segundosRestantes, DURACAO_POMODORO_SEGUNDOS);
  assert.equal(formatarContagemFoco(DURACAO_POMODORO_SEGUNDOS), '25:00');
  assert.equal(formatarContagemFoco(65), '01:05');
  assert.throws(() => formatarContagemFoco(-1), /não negativo/);
  assert.throws(() => new CronometroFoco({ duracaoSegundos: 0 }), /inteiro positivo/);

  const { AudioContextFake: ContextoFake, metricas } = criarAudioContextFake();
  const pararChuva = await iniciarSomAmbiente('chuva', ContextoFake);
  await pararChuva();
  const pararLofi = await iniciarSomAmbiente('lofi', ContextoFake);
  await pararLofi();
  assert.ok(metricas.osciladores > 2);
  assert.ok(metricas.fontesBuffer > 2);
  assert.equal(metricas.fechamentos, 2);
  await assert.rejects(iniciarSomAmbiente('voz', ContextoFake), /som ambiente válido/);
  await assert.rejects(
    iniciarSomAmbiente('chuva', null),
    /não oferece suporte a áudio ambiente/,
  );

  class AudioBloqueado {
    constructor() {
      this.state = 'suspended';
    }

    async resume() {}

    async close() {}
  }
  await assert.rejects(
    iniciarSomAmbiente('chuva', AudioBloqueado),
    /navegador bloqueou o áudio/i,
  );
}

test('executa isoladamente os cenários e casos de borda da Issue 30', async () => {
  await executarTesteUnitarioIssue30();
});
