import assert from 'node:assert/strict';
import test from 'node:test';
import { consultarRetrospectiva } from '../src/copilot.js';
import { TodoStore } from '../src/store.js';
import {
  gerarRetrospectivaLocal,
  MIN_TAREFAS_RETROSPECTIVA,
  montarHistoricoRetrospectiva,
  temDadosSuficientesParaRetrospectiva,
} from '../src/retrospective.js';

function criarArmazenamento() {
  let conteudo = JSON.stringify([]);
  return {
    getItem() {
      return conteudo;
    },
    setItem(_chave, valor) {
      conteudo = valor;
    },
    lerTarefas() {
      return JSON.parse(conteudo);
    },
  };
}

function criarTarefaConcluida(id, data, extras = {}) {
  return {
    id,
    titulo: `Tarefa ${id}`,
    concluida: true,
    concluidaEm: new Date(data).toISOString(),
    prioridade: 'media',
    energia: 'media',
    tempoGasto: 1,
    ...extras,
  };
}

function resposta(dados, ok = true) {
  return { ok, json: async () => dados };
}

export async function executarTesteUnitarioIssue32() {
  assert.equal(MIN_TAREFAS_RETROSPECTIVA, 2);

  const armazenamento = criarArmazenamento();
  const store = new TodoStore(armazenamento);
  const tarefa = store.adicionarComPrioridade('Preparar relatório', 'alta');
  store.definirEnergia(tarefa.id, 'baixa', new Date(2026, 10, 30, 8));
  store.alternar(tarefa.id);

  let concluida = store.listar()[0];
  assert.equal(concluida.concluida, true);
  assert.equal(Number.isFinite(Date.parse(concluida.concluidaEm)), true);
  assert.equal(concluida.prioridadeAoConcluir, 'alta');
  assert.equal(concluida.energiaAoConcluir, 'baixa');
  assert.equal(armazenamento.lerTarefas()[0].energiaAoConcluir, 'baixa');
  assert.equal(armazenamento.lerTarefas()[0].prioridadeAoConcluir, 'alta');

  store.definirEnergia(tarefa.id, 'alta', new Date(2026, 10, 30, 15));
  concluida = store.listar()[0];
  assert.equal(concluida.energia, 'alta');
  assert.equal(concluida.prioridadeAoConcluir, 'alta');
  assert.equal(concluida.energiaAoConcluir, 'baixa');

  const storeImportado = new TodoStore(criarArmazenamento());
  storeImportado.importar(store.exportar());
  assert.equal(storeImportado.listar()[0].prioridadeAoConcluir, 'alta');
  assert.equal(storeImportado.listar()[0].energiaAoConcluir, 'baixa');

  const estadoAntesDeImportarInvalido = storeImportado.listar();
  assert.throws(
    () => storeImportado.importar(JSON.stringify([{
      ...estadoAntesDeImportarInvalido[0],
      energiaAoConcluir: 'urgente',
    }])),
    /energia na conclusão/,
  );
  assert.deepEqual(storeImportado.listar(), estadoAntesDeImportarInvalido);

  store.alternar(tarefa.id);
  const pendente = store.listar()[0];
  assert.equal(pendente.concluida, false);
  assert.equal('concluidaEm' in pendente, false);
  assert.equal('energiaAoConcluir' in pendente, false);
  assert.equal('prioridadeAoConcluir' in pendente, false);

  const storeMisto = new TodoStore(null);
  const jaConcluida = storeMisto.adicionar('Concluída antes');
  storeMisto.definirEnergia(jaConcluida.id, 'alta');
  storeMisto.alternar(jaConcluida.id);
  const horarioOriginal = storeMisto.listar()[0].concluidaEm;
  storeMisto.adicionar('Concluir agora');
  storeMisto.alternarTodas();
  assert.equal(storeMisto.listar()[0].concluidaEm, horarioOriginal);
  assert.equal(storeMisto.listar()[0].energiaAoConcluir, 'alta');

  const tarefasEmLote = [
    store.adicionar('Tarefa em lote 1'),
    store.adicionar('Tarefa em lote 2'),
  ];
  store.definirEnergia(tarefasEmLote[0].id, 'alta');
  store.definirEnergia(tarefasEmLote[1].id, 'baixa');
  store.alternarTodas();
  const idsEmLote = new Set(tarefasEmLote.map((item) => item.id));
  const concluidasEmLote = store.listar().filter((item) => idsEmLote.has(item.id));
  assert.equal(concluidasEmLote.length, 2);
  assert.equal(concluidasEmLote[0].concluidaEm, concluidasEmLote[1].concluidaEm);
  assert.deepEqual(
    concluidasEmLote.map((item) => item.energiaAoConcluir),
    ['alta', 'baixa'],
  );
  assert.deepEqual(
    new TodoStore(armazenamento).listar()
      .filter((item) => idsEmLote.has(item.id))
      .map((item) => item.concluidaEm),
    concluidasEmLote.map((item) => item.concluidaEm),
  );
  store.alternarTodas();
  assert.ok(store.listar().every((item) => !item.concluida && !item.concluidaEm));

  const agora = new Date(2026, 10, 30, 12);
  const registros = [
    criarTarefaConcluida('inicio-dia', new Date(2026, 10, 30, 0), {
      prioridade: 'alta',
      energia: 'baixa',
      energiaAoConcluir: 'baixa',
      prioridadeAoConcluir: 'alta',
    }),
    criarTarefaConcluida('fim-dia', new Date(2026, 10, 30, 23, 59, 59)),
    criarTarefaConcluida('dia-anterior', new Date(2026, 10, 29, 23, 59, 59)),
    criarTarefaConcluida('proximo-dia', new Date(2026, 11, 1, 0)),
    criarTarefaConcluida('proxima-semana', new Date(2026, 11, 7, 0)),
    { ...criarTarefaConcluida('pendente', new Date(2026, 10, 30, 9)), concluida: false },
    { ...criarTarefaConcluida('data-invalida', new Date(2026, 10, 30, 9)), concluidaEm: 'inválida' },
    { id: 'legada', titulo: 'Sem horário registrado', concluida: true, energia: 'media' },
    { ...criarTarefaConcluida('energia-invalida', new Date(2026, 10, 30, 9)), energia: 'inválida', energiaAoConcluir: 'inválida' },
  ];

  const diario = montarHistoricoRetrospectiva(registros, 'dia', agora);
  assert.deepEqual(diario.tarefas.map((item) => item.titulo), ['Tarefa inicio-dia', 'Tarefa fim-dia']);
  assert.equal(diario.tarefas[0].prioridade, 'alta');
  assert.equal(diario.tarefas[0].energia, 'baixa');
  assert.equal(diario.tarefas[0].tempoGasto, 1);
  assert.equal(temDadosSuficientesParaRetrospectiva(diario), true);

  const semanal = montarHistoricoRetrospectiva(registros, 'semana', agora);
  assert.deepEqual(semanal.tarefas.map((item) => item.titulo), [
    'Tarefa inicio-dia',
    'Tarefa fim-dia',
    'Tarefa proximo-dia',
  ]);
  assert.equal(temDadosSuficientesParaRetrospectiva({ tarefas: [] }), false);
  assert.equal(temDadosSuficientesParaRetrospectiva({ tarefas: [{}] }), false);
  assert.equal(
    temDadosSuficientesParaRetrospectiva({ tarefas: [{}, {}] }),
    true,
  );
  assert.throws(() => montarHistoricoRetrospectiva({}, 'dia', agora), /lista/);
  assert.throws(() => montarHistoricoRetrospectiva([], 'mensal', agora), /período/);
  assert.throws(() => montarHistoricoRetrospectiva([], 'dia', new Date(Number.NaN)), /data de referência/);

  const historicoLocal = {
    tarefas: [
      {
        titulo: 'Urgente e simples',
        prioridade: 'alta',
        energia: 'baixa',
        concluidaEm: new Date(2026, 10, 30, 8).toISOString(),
        tempoGasto: 0.5,
      },
      {
        titulo: 'Trabalho focado 1',
        prioridade: 'baixa',
        energia: 'alta',
        concluidaEm: new Date(2026, 10, 30, 9).toISOString(),
        tempoGasto: 1,
      },
      {
        titulo: 'Trabalho focado 2',
        prioridade: 'media',
        energia: 'alta',
        concluidaEm: new Date(2026, 10, 30, 10).toISOString(),
        tempoGasto: 1.5,
      },
    ],
  };
  const relatorioLocal = gerarRetrospectivaLocal(historicoLocal);
  assert.match(relatorioLocal, /Importância \(prioridade\): alta 1, média 1, baixa 1/);
  assert.match(relatorioLocal, /Energia necessária para executar: alta 2, média 0, baixa 1/);
  assert.match(relatorioLocal, /2 de 2 tarefas de alta energia foram concluídas durante a manhã/);
  assert.throws(
    () => gerarRetrospectivaLocal({ tarefas: [historicoLocal.tarefas[0]] }),
    /pelo menos 2 tarefas/,
  );

  const historico = {
    ...diario,
    tarefas: [
      { titulo: 'Manhã', concluidaEm: '2026-11-30T08:00:00.000Z', prioridade: 'alta', energia: 'baixa', tempoGasto: 1 },
      { titulo: 'Tarde', concluidaEm: '2026-11-30T15:00:00.000Z', prioridade: 'baixa', energia: 'alta', tempoGasto: 2 },
    ],
  };
  let corpoEnviado;
  const relatorio = await consultarRetrospectiva(historico, {
    endpoint: '/api/copilot',
    fetchImpl: async (url, options) => {
      assert.equal(url, '/api/copilot');
      assert.equal(options.method, 'POST');
      corpoEnviado = JSON.parse(options.body);
      return resposta({ relatorio: '  Bom ritmo pela manhã.  ' });
    },
  });
  assert.equal(relatorio, 'Bom ritmo pela manhã.');
  assert.deepEqual(corpoEnviado, {
    acao: 'retrospectiva',
    periodo: 'dia',
    inicio: diario.inicio,
    fim: diario.fim,
    tarefas: historico.tarefas,
  });

  await assert.rejects(
    consultarRetrospectiva({ ...historico, periodo: 'mês' }, { endpoint: '/api/copilot' }),
    /histórico.*inválido/i,
  );
  await assert.rejects(
    consultarRetrospectiva(historico, { endpoint: '', fetchImpl: async () => resposta({}) }),
    /Não foi possível gerar a retrospectiva/,
  );
  await assert.rejects(
    consultarRetrospectiva(historico, {
      endpoint: '/api/copilot',
      fetchImpl: async () => resposta({}, false),
    }),
    /Não foi possível gerar a retrospectiva/,
  );
  await assert.rejects(
    consultarRetrospectiva(historico, {
      endpoint: '/api/copilot',
      fetchImpl: async () => resposta({ relatorio: '   ' }),
    }),
    /Não foi possível gerar a retrospectiva/,
  );
  await assert.rejects(
    consultarRetrospectiva(historico, {
      endpoint: '/api/copilot',
      fetchImpl: async () => { throw new Error('offline'); },
    }),
    /Não foi possível gerar a retrospectiva/,
  );
  await assert.rejects(
    consultarRetrospectiva(historico, {
      endpoint: '/api/copilot',
      timeoutMs: 1,
      fetchImpl: async () => new Promise(() => {}),
    }),
    /Não foi possível gerar a retrospectiva/,
  );
  assert.equal(
    await consultarRetrospectiva(historico, {
      endpoint: '/api/copilot',
      fetchImpl: async () => resposta({ relatorio: 'Tente novamente' }),
    }),
    'Tente novamente',
  );
}

test('executa isoladamente os cenários e casos de borda da retrospectiva', async () => {
  await executarTesteUnitarioIssue32();
});
