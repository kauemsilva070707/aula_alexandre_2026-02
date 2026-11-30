import assert from 'node:assert/strict';
import test from 'node:test';
import { agruparTarefasPorVisualizacao, criarLinkDoApp } from '../src/task-views.js';
import { TodoStore } from '../src/store.js';

function criarArmazenamentoCompartilhado() {
  let conteudo = null;
  return {
    getItem() {
      return conteudo;
    },
    setItem(_chave, valor) {
      conteudo = valor;
    },
  };
}

export function verificarCenariosIssue31Local() {
  const tarefas = [
    { id: 'a', titulo: 'Sem prazo', concluida: false, prazo: null },
    { id: 'b', titulo: 'Prazo futuro', concluida: false, prazo: '2026-12-10' },
    { id: 'c', titulo: 'Concluída', concluida: true, prazo: '2026-12-01' },
    { id: 'd', titulo: 'Mesmo dia', concluida: false, prazo: '2026-12-10' },
  ];

  assert.deepEqual(
    agruparTarefasPorVisualizacao(tarefas, 'lista')[0].tarefas,
    tarefas,
  );
  const kanban = agruparTarefasPorVisualizacao(tarefas, 'kanban');
  assert.deepEqual(kanban.map((grupo) => grupo.tarefas.map((tarefa) => tarefa.id)), [
    ['a', 'b', 'd'],
    ['c'],
  ]);
  const calendario = agruparTarefasPorVisualizacao(tarefas, 'calendario');
  assert.deepEqual(calendario.map((grupo) => grupo.id), [
    '2026-12-01',
    '2026-12-10',
    'sem-prazo',
  ]);
  assert.deepEqual(calendario[1].tarefas.map((tarefa) => tarefa.id), ['b', 'd']);
  assert.deepEqual(agruparTarefasPorVisualizacao([], 'calendario'), []);
  assert.throws(() => agruparTarefasPorVisualizacao(tarefas, 'desconhecida'), /não é válida/);
  assert.throws(() => agruparTarefasPorVisualizacao(null, 'lista'), /lista/);

  assert.equal(
    criarLinkDoApp('https://exemplo.test/todolab/?visualizacao=kanban#tarefas'),
    'https://exemplo.test/todolab/',
  );
  assert.throws(() => criarLinkDoApp('file:///todo/index.html'), /HTTP ou HTTPS/);
  assert.throws(() => criarLinkDoApp('endereço inválido'), /não é válido/);

  const armazenamento = criarArmazenamentoCompartilhado();
  const primeiraAba = new TodoStore(armazenamento);
  const segundaAba = new TodoStore(armazenamento);
  const tarefa = primeiraAba.adicionar('Alteração local');
  assert.equal(segundaAba.listar().length, 0);
  segundaAba.recarregar();
  assert.equal(segundaAba.listar()[0].id, tarefa.id);
  segundaAba.alternar(tarefa.id);
  primeiraAba.recarregar();
  assert.equal(primeiraAba.listar()[0].concluida, true);

  const storePrazos = new TodoStore(null);
  const tarefaComPrazo = storePrazos.adicionar('Prazo editável');
  assert.equal(storePrazos.definirPrazo(tarefaComPrazo.id, '2026-12-10'), true);
  assert.equal(storePrazos.listar()[0].prazo, '2026-12-10');
  assert.equal(storePrazos.definirPrazo(tarefaComPrazo.id, '2026-02-30'), false);
  assert.equal(storePrazos.listar()[0].prazo, '2026-12-10');
  assert.equal(storePrazos.definirPrazo(tarefaComPrazo.id, ''), true);
  assert.equal(storePrazos.listar()[0].prazo, null);
  assert.equal(storePrazos.definirPrazo('inexistente', '2026-12-10'), false);
}

test('visualizações e compartilhamento local cobrem cenários válidos e limites', () => {
  verificarCenariosIssue31Local();
});
