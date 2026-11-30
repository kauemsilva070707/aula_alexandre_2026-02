import {
  filtrarOrdenarTarefas,
  temDesvioDeEstimativa,
  temTarefasConcluidas,
  TodoStore,
} from './store.js';
import { consultarCopiloto, interpretarEntradaNatural } from './copilot.js';
import { mostrarToastAdicao, mostrarToastConclusao, mostrarToastExclusao } from './toast.js';

const store = new TodoStore();
const form = document.querySelector('#todo-form');
const input = document.querySelector('#todo-input');
const list = document.querySelector('#todo-list');
const emptyState = document.querySelector('#empty-state');
const totalTasks = document.querySelector('#total-tasks');
const pendingTasks = document.querySelector('#pending-tasks');
const completedTasks = document.querySelector('#completed-tasks');
const completionPercentage = document.querySelector('#completion-percentage');
const priorityInput = document.querySelector('#todo-priority');
const deadlineInput = document.querySelector('#todo-deadline');
const estimatedTimeInput = document.querySelector('#todo-estimated-time');
const searchInput = document.querySelector('#todo-search');
const sortInput = document.querySelector('#todo-sort');
const filterButtons = document.querySelectorAll('[data-status-filter]');
const clearCompletedButton = document.querySelector('#clear-completed');
const toggleAllCheckbox = document.querySelector('#toggle-all-tasks');
const toggleAllLabel = document.querySelector('#toggle-all-label');
let tarefaEmEdicao = null;
let filtroStatus = 'todas';

function render() {
  const tarefas = store.listar();
  const tarefasVisiveis = filtrarOrdenarTarefas(tarefas, {
    busca: searchInput.value,
    status: filtroStatus,
    ordenacao: sortInput.value,
  });
  const estatisticas = store.estatisticas();
  list.replaceChildren();
  emptyState.hidden = tarefasVisiveis.length > 0;
  emptyState.textContent = tarefas.length === 0
    ? 'Nenhuma tarefa ainda. Comece com um critério claro.'
    : 'Nenhuma tarefa corresponde à busca ou ao filtro.';
  for (const button of filterButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.statusFilter === filtroStatus));
  }
  totalTasks.textContent = estatisticas.total;
  pendingTasks.textContent = estatisticas.pendentes;
  completedTasks.textContent = estatisticas.concluidas;
  completionPercentage.textContent = `${estatisticas.percentualConclusao}%`;
  clearCompletedButton.hidden = !temTarefasConcluidas(tarefas);
  toggleAllCheckbox.disabled = tarefas.length === 0;
  toggleAllCheckbox.checked = tarefas.length > 0 && estatisticas.concluidas === tarefas.length;
  toggleAllCheckbox.indeterminate = estatisticas.concluidas > 0
    && estatisticas.concluidas < tarefas.length;
  const todasConcluidas = tarefas.length > 0 && estatisticas.concluidas === tarefas.length;
  toggleAllLabel.textContent = todasConcluidas ? 'Desmarcar todas' : 'Marcar todas';
  toggleAllCheckbox.setAttribute(
    'aria-label',
    todasConcluidas ? 'Desmarcar todas as tarefas' : 'Marcar todas as tarefas',
  );

  for (const tarefa of tarefasVisiveis) {
    const item = document.createElement('li');
    item.className = `todo ${tarefa.concluida ? 'todo--done' : ''}`;
    item.dataset.id = tarefa.id;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = tarefa.concluida;
    checkbox.setAttribute('aria-label', `Marcar ${tarefa.titulo} como concluída`);
    checkbox.addEventListener('change', () => {
      store.alternar(tarefa.id);
      mostrarToastConclusao();
      render();
    });

    if (tarefaEmEdicao === tarefa.id) {
      const editor = document.createElement('input');
      editor.type = 'text';
      editor.value = tarefa.titulo.trim();
      editor.required = true;
      editor.className = 'todo-editor';
      editor.setAttribute('aria-label', `Editar tarefa ${tarefa.titulo}`);

      const prioridadeEditor = document.createElement('select');
      prioridadeEditor.className = 'todo-editor';
      prioridadeEditor.setAttribute('aria-label', `Prioridade de ${tarefa.titulo}`);
      const prioridades = [
        { valor: 'alta', rotulo: 'Alta' },
        { valor: 'media', rotulo: 'Média' },
        { valor: 'baixa', rotulo: 'Baixa' },
      ];
      for (const prioridade of prioridades) {
        const option = document.createElement('option');
        option.value = prioridade.valor;
        option.textContent = prioridade.rotulo;
        option.selected = prioridade.valor === tarefa.prioridade;
        prioridadeEditor.append(option);
      }

      const prazoEditor = document.createElement('input');
      prazoEditor.type = 'date';
      prazoEditor.value = tarefa.prazo ?? '';
      prazoEditor.required = true;
      prazoEditor.className = 'todo-editor';
      prazoEditor.setAttribute('aria-label', `Prazo de ${tarefa.titulo}`);

      const tempoGastoEditor = document.createElement('input');
      tempoGastoEditor.type = 'number';
      tempoGastoEditor.min = '0';
      tempoGastoEditor.step = 'any';
      tempoGastoEditor.required = true;
      tempoGastoEditor.value = String(tarefa.tempoGasto);
      tempoGastoEditor.className = 'todo-editor';
      tempoGastoEditor.setAttribute('aria-label', `Tempo gasto em ${tarefa.titulo}, em horas`);

      const camposEdicao = document.createElement('div');
      camposEdicao.className = 'todo-edit-fields';
      camposEdicao.append(editor, prioridadeEditor, prazoEditor, tempoGastoEditor);

      const actions = document.createElement('div');
      actions.className = 'todo-actions';

      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'edit';
      save.textContent = 'Salvar';
      save.addEventListener('click', () => {
        if (!tempoGastoEditor.reportValidity()) return;
        const salvo = store.editarDetalhesComTempoGasto(
          tarefa.id,
          editor.value,
          prioridadeEditor.value,
          prazoEditor.value,
          tempoGastoEditor.valueAsNumber,
        );
        if (!salvo) return;
        tarefaEmEdicao = null;
        render();
      });

      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'remove';
      cancel.textContent = 'Cancelar';
      cancel.addEventListener('click', () => {
        tarefaEmEdicao = null;
        render();
      });

      for (const campo of [editor, prioridadeEditor, prazoEditor, tempoGastoEditor]) {
        campo.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') save.click();
          if (event.key === 'Escape') cancel.click();
        });
      }

      actions.append(save, cancel);
      item.append(checkbox, camposEdicao, actions);
      list.append(item);
      editor.focus();
      continue;
    }

    const title = document.createElement('span');
    title.textContent = tarefa.titulo;
    if (tarefa.parentId) {
      const tarefaPrincipal = store.listar().find((item) => item.id === tarefa.parentId);
      if (tarefaPrincipal) {
        const vinculo = document.createElement('small');
        vinculo.textContent = ` · Subtarefa de: ${tarefaPrincipal.titulo}`;
        title.append(vinculo);
      }
    }
    const priority = document.createElement('small');
    const priorityLabels = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
    const prazoLabel = tarefa.prazo
      ? ` · Prazo: ${formatarPrazo(tarefa.prazo)}`
      : ' · Prazo não definido';
    const horarioLabel = tarefa.horario ? ` · Horário: ${tarefa.horario}` : '';
    priority.textContent = ` · Prioridade: ${priorityLabels[tarefa.prioridade]}${prazoLabel}${horarioLabel}`;
    title.append(priority);
    const esforco = document.createElement('small');
    esforco.className = `todo-time${temDesvioDeEstimativa(tarefa) ? ' todo-time--alert' : ''}`;
    esforco.textContent = ` · Estimado: ${formatarTempo(tarefa.tempoEstimado)}`
      + ` · Gasto: ${formatarTempo(tarefa.tempoGasto)}`;
    esforco.setAttribute(
      'aria-label',
      temDesvioDeEstimativa(tarefa)
        ? 'Tempo gasto acima da estimativa'
        : 'Tempo gasto dentro da estimativa',
    );
    title.append(esforco);

    const actions = document.createElement('div');
    actions.className = 'todo-actions';

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'edit';
    edit.textContent = 'Editar';
    edit.setAttribute('aria-label', `Editar ${tarefa.titulo}`);
    edit.addEventListener('click', () => {
      tarefaEmEdicao = tarefa.id;
      render();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = 'Remover';
    remove.setAttribute('aria-label', `Remover ${tarefa.titulo}`);
    remove.addEventListener('click', () => {
      const confirmou = globalThis.confirm(`Deseja excluir a tarefa "${tarefa.titulo}"?`);
      if (!confirmou) return;
      store.remover(tarefa.id);
      mostrarToastExclusao();
      render();
    });

    actions.append(edit, remove);
    item.append(checkbox, title, actions);
    list.append(item);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const interpretacao = interpretarEntradaNatural(input.value);
  const tarefa = store.adicionarComHorario(
    interpretacao.titulo || input.value,
    interpretacao.prioridade || priorityInput.value,
    interpretacao.prazo || deadlineInput.value || null,
    interpretacao.horario,
    estimatedTimeInput.value === '' ? null : estimatedTimeInput.valueAsNumber,
  );
  if (!tarefa) {
    input.focus();
    return;
  }
  input.value = '';
  deadlineInput.value = '';
  estimatedTimeInput.value = '';
  input.focus();
  mostrarToastAdicao();
  render();
});

searchInput.addEventListener('input', render);
sortInput.addEventListener('change', render);

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    filtroStatus = button.dataset.statusFilter;
    render();
  });
}

clearCompletedButton.addEventListener('click', () => {
  const quantidade = store.estatisticas().concluidas;
  if (quantidade === 0) return;

  const descricaoTarefas = quantidade === 1 ? 'tarefa concluída' : 'tarefas concluídas';
  const confirmou = globalThis.confirm(
    `Deseja excluir ${quantidade} ${descricaoTarefas}?`,
  );
  if (!confirmou) return;

  store.limparConcluidas();
  mostrarToastExclusao();
  render();
});

toggleAllCheckbox.addEventListener('change', () => {
  store.alternarTodas();
  mostrarToastConclusao();
  render();
});

function formatarPrazo(prazo) {
  const [ano, mes, dia] = prazo.split('-');
  return `${dia}/${mes}/${ano}`;
}

function formatarTempo(tempo) {
  return tempo === null ? 'não definido' : `${tempo} h`;
}

render();

document.getElementById('btn-export').addEventListener('click', () => {
  const tarefas = store.listar();
  if (tarefas.length === 0) {
    exibirErro('Não há tarefas cadastradas para exportar.');
    return;
  }

  const blob = new Blob([store.exportar()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.href = url;
  downloadAnchor.download = `todolist-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  document.body.removeChild(downloadAnchor);
  URL.revokeObjectURL(url);
});

const btnImportTrigger = document.getElementById('btn-import-trigger');
const inputImport = document.getElementById('input-import');
const feedbackMessage = document.getElementById('feedback-message');

btnImportTrigger.addEventListener('click', () => {
  inputImport.click();
});

inputImport.addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const formatoJson = file.type === 'application/json'
    || file.type.endsWith('+json')
    || /\.json$/i.test(file.name);
  if (!formatoJson) {
    exibirErro('Formato de arquivo inválido. Selecione um arquivo JSON.');
    inputImport.value = '';
    return;
  }

  try {
    store.importar(await file.text());
  } catch (error) {
    exibirErro(`Erro ao importar: ${error.message}`);
    return;
  } finally {
    inputImport.value = '';
  }

  render();
  exibirSucesso('Tarefas importadas com sucesso!');
});

const breakdownButton = document.querySelector('#copilot-breakdown');
const suggestButton = document.querySelector('#copilot-suggest');

breakdownButton.addEventListener('click', async () => {
  if (!input.value.trim()) {
    exibirErro('Digite uma tarefa principal antes de gerar subtarefas.');
    input.focus();
    return;
  }

  breakdownButton.disabled = true;
  try {
    const resultado = await consultarCopiloto('decompor', input.value, {
      endpoint: obterEndpointCopiloto(),
    });
    const tarefaPrincipal = store.adicionar(input.value);
    if (!tarefaPrincipal) throw new Error('Não foi possível salvar a tarefa principal.');
    store.adicionarSubtarefas(tarefaPrincipal.id, resultado.subtarefas);
    input.value = '';
    mostrarToastAdicao();
    render();
    exibirSucesso('Tarefa principal e subtarefas adicionadas.');
  } catch (error) {
    exibirErro(error.message);
  } finally {
    breakdownButton.disabled = false;
  }
});

suggestButton.addEventListener('click', async () => {
  if (!input.value.trim()) {
    exibirErro('Digite o título da tarefa para receber uma sugestão.');
    input.focus();
    return;
  }

  suggestButton.disabled = true;
  try {
    const sugestao = await consultarCopiloto('sugerir', input.value, {
      endpoint: obterEndpointCopiloto(),
    });
    priorityInput.value = sugestao.prioridade;
    estimatedTimeInput.value = String(sugestao.tempoEstimado);
    exibirSucesso('Estimativa e prioridade sugeridas pelo Co-Piloto.');
  } catch (error) {
    exibirErro(error.message);
  } finally {
    suggestButton.disabled = false;
  }
});

function obterEndpointCopiloto() {
  return document.querySelector('meta[name="todolab-copilot-endpoint"]')?.content
    || globalThis.TODOLAB_COPILOT_ENDPOINT;
}

function exibirErro(mensagem) {
  if (feedbackMessage) {
    feedbackMessage.style.color = 'red';
    feedbackMessage.textContent = mensagem;
  } else {
    alert(mensagem);
  }
}

function exibirSucesso(mensagem) {
  if (feedbackMessage) {
    feedbackMessage.style.color = 'green';
    feedbackMessage.textContent = mensagem;
  } else {
    alert(mensagem);
  }
}