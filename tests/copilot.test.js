import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consultarCopiloto,
  decomporTarefaLocal,
  interpretarEntradaNatural,
  sugerirTempoEPrioridadeLocal,
} from '../src/copilot.js';
import { TodoStore } from '../src/store.js';

function criarArmazenamento(tarefas = []) {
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

function resposta(dados, ok = true) {
  return { ok, json: async () => dados };
}

export async function executarTesteUnitarioCopiloto() {
  const interpretacao = interpretarEntradaNatural(
    'Reunião com o João amanhã às 14h urgente',
    new Date(2026, 10, 30, 12),
  );
  assert.deepEqual(interpretacao, {
    titulo: 'Reunião com o João',
    prazo: '2026-12-01',
    horario: '14:00',
    prioridade: 'alta',
  });
  assert.deepEqual(
    interpretarEntradaNatural('Revisar documento', new Date(2026, 0, 1)),
    { titulo: 'Revisar documento', prazo: null, horario: null, prioridade: null },
  );
  assert.deepEqual(
    interpretarEntradaNatural('  Revisar amanhã às 9:05  ', new Date(2026, 0, 1)),
    { titulo: 'Revisar', prazo: '2026-01-02', horario: '09:05', prioridade: null },
  );
  assert.equal(
    interpretarEntradaNatural('Virada amanhã', new Date(2026, 11, 31)).prazo,
    '2027-01-01',
  );
  assert.equal(interpretarEntradaNatural('   ').titulo, '');
  assert.equal(interpretarEntradaNatural(null).titulo, '');
  assert.equal(
    interpretarEntradaNatural('Agendar às 25h urgente', new Date(2026, 0, 1)).titulo,
    'Agendar às 25h',
  );
  assert.deepEqual(
    interpretarEntradaNatural('Planejar 5 horas de estudo', new Date(2026, 0, 1)),
    { titulo: 'Planejar 5 horas de estudo', prazo: null, horario: null, prioridade: null },
  );
  assert.deepEqual(decomporTarefaLocal('Organizar reunião'), {
    subtarefas: [
      'Definir o resultado esperado para: Organizar reunião',
      'Preparar os recursos necessários para: Organizar reunião',
      'Executar: Organizar reunião',
      'Revisar e validar o resultado de: Organizar reunião',
    ],
  });
  assert.deepEqual(sugerirTempoEPrioridadeLocal('Enviar relatório urgente'), {
    tempoEstimado: 0.5,
    prioridade: 'alta',
  });
  assert.deepEqual(sugerirTempoEPrioridadeLocal('Planejar projeto da equipe'), {
    tempoEstimado: 2,
    prioridade: 'media',
  });
  assert.deepEqual(sugerirTempoEPrioridadeLocal('Revisar quando possível'), {
    tempoEstimado: 0.5,
    prioridade: 'baixa',
  });
  assert.throws(() => decomporTarefaLocal('  '), /descrição/);
  assert.throws(() => sugerirTempoEPrioridadeLocal('  '), /descrição/);

  const armazenamento = criarArmazenamento();
  const store = new TodoStore(armazenamento);
  const tarefaPrincipal = store.adicionar('Organizar festa de aniversário');
  const breakdown = await consultarCopiloto('decompor', tarefaPrincipal.titulo, {
    endpoint: '/api/copilot',
    fetchImpl: async (url, options) => {
      assert.equal(url, '/api/copilot');
      assert.deepEqual(JSON.parse(options.body), {
        acao: 'decompor',
        titulo: 'Organizar festa de aniversário',
      });
      return resposta({ subtarefas: ['Fazer lista de convidados', 'Encomendar bolo'] });
    },
  });
  const subtarefas = store.adicionarSubtarefas(tarefaPrincipal.id, breakdown.subtarefas);
  assert.deepEqual(subtarefas.map((tarefa) => tarefa.parentId), [tarefaPrincipal.id, tarefaPrincipal.id]);
  assert.deepEqual(
    armazenamento.lerTarefas().slice(1).map((tarefa) => tarefa.titulo),
    ['Fazer lista de convidados', 'Encomendar bolo'],
  );

  const sugestao = await consultarCopiloto('sugerir', 'Preparar apresentação', {
    endpoint: '/api/copilot',
    fetchImpl: async () => resposta({ tempoEstimado: 1.5, prioridade: 'alta' }),
  });
  assert.deepEqual(sugestao, { tempoEstimado: 1.5, prioridade: 'alta' });
  const tarefaSugerida = store.adicionarComHorario(
    'Preparar apresentação',
    sugestao.prioridade,
    null,
    null,
    sugestao.tempoEstimado,
  );
  assert.equal(tarefaSugerida.tempoEstimado, 1.5);
  assert.equal(tarefaSugerida.prioridade, 'alta');
  const tarefaNatural = interpretarEntradaNatural(
    'Reunião com o João amanhã às 14h urgente',
    new Date(2026, 10, 30),
  );
  const salvaManualmente = store.adicionarComHorario(
    tarefaNatural.titulo,
    tarefaNatural.prioridade,
    tarefaNatural.prazo,
    tarefaNatural.horario,
  );
  assert.deepEqual(
    {
      titulo: salvaManualmente.titulo,
      prioridade: salvaManualmente.prioridade,
      prazo: salvaManualmente.prazo,
      horario: salvaManualmente.horario,
    },
    {
      titulo: 'Reunião com o João',
      prioridade: 'alta',
      prazo: '2026-12-01',
      horario: '14:00',
    },
  );
  assert.equal(armazenamento.lerTarefas().at(-1).horario, '14:00');
  assert.equal(new TodoStore(armazenamento).listar().at(-1).horario, '14:00');
  assert.equal(store.adicionarComHorario('Tarefa simples', 'baixa', null, null).prazo, null);
  assert.equal(store.adicionarComHorario('Tarefa inválida', 'alta', null, '25:00'), null);
  assert.throws(() => store.adicionarSubtarefas(tarefaPrincipal.id, []), /pelo menos uma/);
  assert.throws(
    () => store.adicionarSubtarefas(tarefaPrincipal.id, ['Válida', '   ']),
    /título válido/,
  );
  assert.deepEqual(store.adicionarSubtarefas('id-inexistente', ['Não cria']), []);
  assert.equal(store.listar().length, 5);

  const storeComEstimativaDividida = new TodoStore(criarArmazenamento());
  const tarefaMae = storeComEstimativaDividida.adicionarComEstimativa(
    'Preparar entrega',
    'alta',
    '2026-12-10',
    2,
  );
  const filhas = storeComEstimativaDividida.adicionarSubtarefasComDetalhes(
    tarefaMae.id,
    ['Preparar material', 'Revisar material', 'Enviar material'],
    { prazo: '2026-12-10', energia: 'baixa', tempoEstimado: 2 },
  );
  assert.equal(filhas.length, 3);
  assert.ok(filhas.every((tarefa) => (
    tarefa.parentId === tarefaMae.id
    && tarefa.prioridade === 'alta'
    && tarefa.energia === 'baixa'
    && tarefa.prazo === '2026-12-10'
  )));
  assert.ok(Math.abs(
    filhas.reduce((total, tarefa) => total + tarefa.tempoEstimado, 0) - 2,
  ) < Number.EPSILON * 10);
  assert.throws(
    () => storeComEstimativaDividida.adicionarSubtarefasComDetalhes(
      tarefaMae.id,
      ['Inválida'],
      { prazo: '', energia: 'baixa', tempoEstimado: 2 },
    ),
    /Prazo, energia e estimativa válidos/,
  );

  await assert.rejects(
    consultarCopiloto('decompor', 'Tarefa', { endpoint: '', fetchImpl: async () => resposta({}) }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(
    consultarCopiloto('decompor', 'Tarefa', { endpoint: '/api/copilot', fetchImpl: null }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(
    consultarCopiloto('decompor', 'Tarefa', {
      endpoint: '/api/copilot',
      fetchImpl: async () => { throw new Error('offline'); },
    }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(
    consultarCopiloto('sugerir', 'Tarefa', {
      endpoint: '/api/copilot',
      fetchImpl: async () => resposta({}, false),
    }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(
    consultarCopiloto('decompor', 'Tarefa', {
      endpoint: '/api/copilot',
      fetchImpl: async () => resposta({ subtarefas: ['Válida', '  '] }),
    }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(
    consultarCopiloto('sugerir', 'Tarefa', {
      endpoint: '/api/copilot',
      fetchImpl: async () => resposta({ tempoEstimado: -1, prioridade: 'urgente' }),
    }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(
    consultarCopiloto('decompor', 'Tarefa', {
      endpoint: '/api/copilot',
      timeoutMs: 1,
      fetchImpl: async () => new Promise(() => {}),
    }),
    /Não foi possível usar o Co-Piloto/,
  );
  await assert.rejects(consultarCopiloto('decompor', '  '), /Informe um título/);
  await assert.rejects(
    consultarCopiloto('ação-inválida', 'Tarefa', { endpoint: '/api/copilot' }),
    /Ação do Co-Piloto inválida/,
  );

  const antes = store.listar();
  assert.equal(store.adicionar('Continua disponível manualmente').titulo, 'Continua disponível manualmente');
  assert.equal(store.listar().length, antes.length + 1);
}

test('executa isoladamente cenários válidos e casos de borda do Co-Piloto', async () => {
  await executarTesteUnitarioCopiloto();
});
