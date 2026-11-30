const VISUALIZACOES = ['lista', 'kanban', 'calendario'];

export function agruparTarefasPorVisualizacao(tarefas, visualizacao) {
  if (!Array.isArray(tarefas)) {
    throw new TypeError('As tarefas devem ser fornecidas em uma lista.');
  }
  if (!VISUALIZACOES.includes(visualizacao)) {
    throw new Error('A visualização solicitada não é válida.');
  }

  if (visualizacao === 'lista') {
    return [{ id: 'lista', titulo: 'Tarefas', tarefas: [...tarefas] }];
  }

  if (visualizacao === 'kanban') {
    return [
      {
        id: 'pendentes',
        titulo: 'Pendentes',
        tarefas: tarefas.filter((tarefa) => !tarefa.concluida),
      },
      {
        id: 'concluidas',
        titulo: 'Concluídas',
        tarefas: tarefas.filter((tarefa) => tarefa.concluida),
      },
    ];
  }

  const gruposPorPrazo = new Map();
  for (const tarefa of tarefas) {
    const prazo = tarefa.prazo || 'sem-prazo';
    if (!gruposPorPrazo.has(prazo)) {
      gruposPorPrazo.set(prazo, {
        id: prazo,
        titulo: prazo === 'sem-prazo' ? 'Sem prazo' : prazo,
        tarefas: [],
      });
    }
    gruposPorPrazo.get(prazo).tarefas.push(tarefa);
  }

  return [...gruposPorPrazo.values()].sort((a, b) => {
    if (a.id === 'sem-prazo') return 1;
    if (b.id === 'sem-prazo') return -1;
    return a.id.localeCompare(b.id);
  });
}

export function criarLinkDoApp(enderecoAtual) {
  let url;
  try {
    url = new URL(enderecoAtual);
  } catch {
    throw new Error('O endereço do app não é válido.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('O link do app precisa usar HTTP ou HTTPS.');
  }

  url.search = '';
  url.hash = '';
  return url.href;
}
