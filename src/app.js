import {
  filtrarTarefasPorEnergia,
  filtrarOrdenarTarefas,
  temDesvioDeEstimativa,
  temTarefasConcluidas,
  TodoStore,
} from './store.js';
import {
  consultarCopiloto,
  consultarRetrospectiva,
  decomporTarefaLocal,
  interpretarEntradaNatural,
  sugerirTempoEPrioridadeLocal,
} from './copilot.js';
import {
  CronometroFoco,
  DURACAO_POMODORO_SEGUNDOS,
  formatarContagemFoco,
  iniciarSomAmbiente,
} from './focus.js';
import {
  mostrarToastAdicao,
  mostrarToastConclusao,
  mostrarToastExclusao,
  mostrarToastReabertura,
} from './toast.js';
import { agruparTarefasPorVisualizacao, criarLinkDoApp } from './task-views.js';
import {
  gerarRetrospectivaLocal,
  montarHistoricoRetrospectiva,
  temDadosSuficientesParaRetrospectiva,
} from './retrospective.js';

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
const energyInput = document.querySelector('#todo-energy');
const deadlineInput = document.querySelector('#todo-deadline');
const estimatedTimeInput = document.querySelector('#todo-estimated-time');
const searchInput = document.querySelector('#todo-search');
const sortInput = document.querySelector('#todo-sort');
const energyFilterInput = document.querySelector('#todo-energy-filter');
const filterButtons = document.querySelectorAll('[data-status-filter]');
const clearCompletedButton = document.querySelector('#clear-completed');
const toggleAllCheckbox = document.querySelector('#toggle-all-tasks');
const toggleAllLabel = document.querySelector('#toggle-all-label');
const archivedSection = document.querySelector('#archived-tasks');
const archivedList = document.querySelector('#archived-list');
const focusScreen = document.querySelector('#focus-screen');
const focusTaskTitle = document.querySelector('#focus-task-title');
const focusTimerLabel = document.querySelector('#focus-timer');
const focusPauseButton = document.querySelector('#focus-pause');
const focusResetButton = document.querySelector('#focus-reset');
const focusStopButton = document.querySelector('#focus-stop');
const focusSoundInput = document.querySelector('#focus-sound');
const focusSoundButton = document.querySelector('#focus-sound-toggle');
const focusStatus = document.querySelector('#focus-status');
const board = document.querySelector('#todo-board');
const calendar = document.querySelector('#todo-calendar');
const viewButtons = document.querySelectorAll('[data-task-view]');
const shareAppButton = document.querySelector('#share-app-link');
const shareAppUrl = document.querySelector('#share-app-url');
const shareFeedback = document.querySelector('#share-feedback');
const localModeStatus = document.querySelector('#local-mode-status');
const retrospectivePeriod = document.querySelector('#retrospective-period');
const retrospectiveButton = document.querySelector('#analyze-productivity');
const retrospectiveFeedback = document.querySelector('#retrospective-feedback');
const retrospectiveOutput = document.querySelector('#retrospective-output');
const retrospectiveTitle = document.querySelector('#retrospective-title');
const retrospectiveText = document.querySelector('#retrospective-text');
let tarefaEmEdicao = null;
let filtroStatus = 'todas';
let visualizacao = 'lista';
let pararSomAmbiente = null;

const cronometro = new CronometroFoco({
  aoAtualizar: (segundos) => {
    focusTimerLabel.textContent = formatarContagemFoco(segundos);
  },
  aoConcluir: () => {
    focusStatus.textContent = 'Pomodoro concluído. Bom trabalho!';
    void pararSomAtual();
  },
});

function render() {
  const tarefas = store.listar().filter((tarefa) => !tarefa.arquivadaEm);
  const tarefasVisiveis = filtrarTarefasPorEnergia(filtrarOrdenarTarefas(tarefas, {
    busca: searchInput.value,
    status: filtroStatus,
    ordenacao: sortInput.value,
  }), energyFilterInput.value);
  const estatisticas = store.estatisticas();
  list.replaceChildren();
  board.replaceChildren();
  calendar.replaceChildren();
  list.hidden = visualizacao !== 'lista';
  board.hidden = visualizacao !== 'kanban';
  calendar.hidden = visualizacao !== 'calendario';
  emptyState.hidden = tarefasVisiveis.length > 0 || visualizacao !== 'lista';
  emptyState.textContent = tarefasVisiveis.length > 0
    ? ''
    : tarefas.length === 0
      ? 'Nenhuma tarefa ainda. Comece com um critério claro.'
      : energyFilterInput.value !== 'todas'
        ? 'Nenhuma tarefa corresponde à busca, ao filtro ou a esse nível de energia. Experimente outra opção.'
        : 'Nenhuma tarefa corresponde à busca ou ao filtro.';
  for (const button of filterButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.statusFilter === filtroStatus));
  }
  for (const button of viewButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.taskView === visualizacao));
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
      if (checkbox.checked) mostrarToastConclusao();
      else mostrarToastReabertura();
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

      const energiaEditor = document.createElement('select');
      energiaEditor.required = true;
      energiaEditor.className = 'todo-editor';
      energiaEditor.setAttribute('aria-label', `Energia necessária para ${tarefa.titulo}`);
      for (const energia of [
        { valor: 'alta', rotulo: 'Energia alta' },
        { valor: 'media', rotulo: 'Energia média' },
        { valor: 'baixa', rotulo: 'Energia baixa' },
      ]) {
        const option = document.createElement('option');
        option.value = energia.valor;
        option.textContent = energia.rotulo;
        option.selected = energia.valor === tarefa.energia;
        energiaEditor.append(option);
      }

      const prazoEditor = document.createElement('input');
      prazoEditor.type = 'date';
      prazoEditor.value = tarefa.prazo ?? '';
      prazoEditor.required = true;
      prazoEditor.className = 'todo-editor';
      prazoEditor.setAttribute('aria-label', `Prazo de ${tarefa.titulo}`);

      const tempoEstimadoEditor = document.createElement('input');
      tempoEstimadoEditor.type = 'number';
      tempoEstimadoEditor.min = '0';
      tempoEstimadoEditor.step = 'any';
      tempoEstimadoEditor.required = true;
      tempoEstimadoEditor.value = tarefa.tempoEstimado === null
        ? ''
        : String(tarefa.tempoEstimado);
      tempoEstimadoEditor.className = 'todo-editor';
      tempoEstimadoEditor.setAttribute(
        'aria-label',
        `Tempo estimado para ${tarefa.titulo}, em horas`,
      );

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
      camposEdicao.append(
        editor,
        prioridadeEditor,
        energiaEditor,
        prazoEditor,
        tempoEstimadoEditor,
        tempoGastoEditor,
      );

      const actions = document.createElement('div');
      actions.className = 'todo-actions';

      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'edit';
      save.textContent = 'Salvar';
      save.addEventListener('click', () => {
        if (!editor.value.trim()) {
          editor.setCustomValidity('Informe a descrição da tarefa.');
          editor.reportValidity();
          editor.setCustomValidity('');
          return;
        }
        if (
          !prazoEditor.reportValidity()
          || !tempoEstimadoEditor.reportValidity()
          || !tempoGastoEditor.reportValidity()
        ) {
          return;
        }
        const salvo = editarTarefaComTodosOsDetalhes(
          tarefa.id,
          editor.value,
          prioridadeEditor.value,
          energiaEditor.value,
          prazoEditor.value,
          tempoEstimadoEditor.valueAsNumber,
          tempoGastoEditor.valueAsNumber,
        );
        if (!salvo) {
          exibirErro('Confira a descrição, a data e os tempos informados.');
          return;
        }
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

      for (const campo of [
        editor,
        prioridadeEditor,
        energiaEditor,
        prazoEditor,
        tempoEstimadoEditor,
        tempoGastoEditor,
      ]) {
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

    const energiaEditor = document.createElement('select');
    energiaEditor.setAttribute('aria-label', `Nível de energia de ${tarefa.titulo}`);
    for (const energia of [
      { valor: 'alta', rotulo: 'Energia alta' },
      { valor: 'media', rotulo: 'Energia média' },
      { valor: 'baixa', rotulo: 'Energia baixa' },
    ]) {
      const option = document.createElement('option');
      option.value = energia.valor;
      option.textContent = energia.rotulo;
      option.selected = energia.valor === (tarefa.energia ?? 'media');
      energiaEditor.append(option);
    }
    energiaEditor.addEventListener('change', () => {
      store.definirEnergia(tarefa.id, energiaEditor.value);
      render();
    });

    const startFocus = document.createElement('button');
    startFocus.type = 'button';
    startFocus.className = 'start-focus';
    startFocus.textContent = 'Iniciar foco';
    startFocus.setAttribute('aria-label', `Iniciar foco em ${tarefa.titulo}`);
    startFocus.disabled = tarefa.concluida;
    startFocus.addEventListener('click', () => iniciarModoFoco(tarefa));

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

    actions.append(energiaEditor, startFocus, edit, remove);
    item.append(checkbox, title, actions);
    list.append(item);
  }

  if (visualizacao === 'kanban') renderizarKanban(tarefasVisiveis);
  if (visualizacao === 'calendario') renderizarCalendario(tarefasVisiveis);
  renderizarArquivadas();
}

function criarCartaoDeVisualizacao(tarefa) {
  const cartao = document.createElement('article');
  cartao.className = `view-task ${tarefa.concluida ? 'view-task--done' : ''}`;
  cartao.dataset.id = tarefa.id;

  const titulo = document.createElement('strong');
  titulo.textContent = tarefa.titulo;
  const prazo = document.createElement('input');
  prazo.type = 'date';
  prazo.value = tarefa.prazo ?? '';
  prazo.setAttribute('aria-label', `Prazo de ${tarefa.titulo}`);
  prazo.addEventListener('change', () => {
    if (!store.definirPrazo(tarefa.id, prazo.value || null)) {
      prazo.value = tarefa.prazo ?? '';
      return;
    }
    render();
  });

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = tarefa.concluida;
  checkbox.setAttribute('aria-label', `Marcar ${tarefa.titulo} como concluída`);
  checkbox.addEventListener('change', () => {
    store.alternar(tarefa.id);
    if (checkbox.checked) mostrarToastConclusao();
    else mostrarToastReabertura();
    render();
  });

  const conteudo = document.createElement('div');
  conteudo.className = 'view-task__content';
  conteudo.append(titulo, prazo);
  cartao.append(checkbox, conteudo);
  return cartao;
}

function renderizarKanban(tarefas) {
  for (const grupo of agruparTarefasPorVisualizacao(tarefas, 'kanban')) {
    const coluna = document.createElement('section');
    coluna.className = 'kanban-column';
    coluna.dataset.status = grupo.id;
    const titulo = document.createElement('h3');
    titulo.textContent = `${grupo.titulo} (${grupo.tarefas.length})`;
    const cartoes = document.createElement('div');
    cartoes.className = 'kanban-column__tasks';
    coluna.append(titulo, cartoes);
    coluna.addEventListener('dragover', (event) => event.preventDefault());
    coluna.addEventListener('drop', (event) => {
      event.preventDefault();
      const id = event.dataTransfer?.getData('text/plain');
      const tarefa = store.listar().find((item) => item.id === id && !item.arquivadaEm);
      if (!tarefa || tarefa.concluida === (grupo.id === 'concluidas')) return;
      store.alternar(tarefa.id);
      render();
    });

    for (const tarefa of grupo.tarefas) {
      const cartao = criarCartaoDeVisualizacao(tarefa);
      cartao.draggable = true;
      cartao.addEventListener('dragstart', (event) => {
        event.dataTransfer?.setData('text/plain', tarefa.id);
      });
      cartoes.append(cartao);
    }
    board.append(coluna);
  }
}

function renderizarCalendario(tarefas) {
  const grupos = agruparTarefasPorVisualizacao(tarefas, 'calendario');
  if (grupos.length === 0) {
    const vazio = document.createElement('p');
    vazio.className = 'view-empty';
    vazio.textContent = 'Nenhuma tarefa para exibir no calendário.';
    calendar.append(vazio);
    return;
  }

  for (const grupo of grupos) {
    const secao = document.createElement('section');
    secao.className = 'calendar-day';
    const titulo = document.createElement('h3');
    titulo.textContent = grupo.id === 'sem-prazo'
      ? grupo.titulo
      : `${formatarPrazo(grupo.id)} · ${grupo.tarefas.length}`;
    const cartoes = document.createElement('div');
    cartoes.className = 'calendar-day__tasks';
    for (const tarefa of grupo.tarefas) cartoes.append(criarCartaoDeVisualizacao(tarefa));
    secao.append(titulo, cartoes);
    calendar.append(secao);
  }
}

function obterDadosNovaTarefa() {
  const interpretacao = interpretarEntradaNatural(input.value);
  const titulo = interpretacao.titulo || input.value;
  if (interpretacao.prazo) deadlineInput.value = interpretacao.prazo;

  if (!titulo.trim()) {
    input.setCustomValidity('Informe a descrição da tarefa.');
    input.reportValidity();
    input.setCustomValidity('');
    input.focus();
    return null;
  }
  if (!deadlineInput.reportValidity()) {
    deadlineInput.focus();
    return null;
  }
  if (!estimatedTimeInput.reportValidity()) {
    estimatedTimeInput.focus();
    return null;
  }

  return {
    titulo,
    prioridade: interpretacao.prioridade || priorityInput.value,
    energia: energyInput.value,
    prazo: deadlineInput.value,
    horario: interpretacao.horario,
    tempoEstimado: estimatedTimeInput.valueAsNumber,
  };
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const dados = obterDadosNovaTarefa();
  if (!dados) return;

  const tarefa = store.adicionarComHorario(
    dados.titulo,
    dados.prioridade,
    dados.prazo,
    dados.horario,
    dados.tempoEstimado,
  );
  if (!tarefa) {
    exibirErro('Não foi possível salvar a tarefa. Confira os campos obrigatórios.');
    input.focus();
    return;
  }
  store.definirEnergia(tarefa.id, dados.energia);
  input.value = '';
  deadlineInput.value = '';
  estimatedTimeInput.value = '';
  input.focus();
  mostrarToastAdicao();
  render();
});
form.noValidate = true;

function renderizarArquivadas() {
  const tarefas = store.listarArquivadas();
  archivedSection.hidden = tarefas.length === 0;
  archivedList.replaceChildren();

  for (const tarefa of tarefas) {
    const item = document.createElement('li');
    item.className = 'todo todo--archived';
    const descricao = document.createElement('span');
    descricao.textContent = `${tarefa.titulo} · Você ainda quer fazê-la?`;

    const actions = document.createElement('div');
    actions.className = 'todo-actions';
    const reativar = document.createElement('button');
    reativar.type = 'button';
    reativar.className = 'restore-archived';
    reativar.textContent = 'Reativar';
    reativar.addEventListener('click', () => {
      store.reativarArquivada(tarefa.id);
      render();
    });

    const descartar = document.createElement('button');
    descartar.type = 'button';
    descartar.className = 'remove';
    descartar.textContent = 'Descartar';
    descartar.addEventListener('click', () => {
      const confirmou = globalThis.confirm(
        `Descartar definitivamente a tarefa "${tarefa.titulo}"?`,
      );
      if (!confirmou) return;
      store.descartarArquivada(tarefa.id);
      render();
    });

    actions.append(reativar, descartar);
    item.append(descricao, actions);
    archivedList.append(item);
  }
}

function iniciarModoFoco(tarefa) {
  if (tarefa.concluida) return;
  store.registrarInteracao(tarefa.id);
  focusTaskTitle.textContent = tarefa.titulo;
  focusStatus.textContent = '';
  focusPauseButton.textContent = 'Pausar';
  focusScreen.hidden = false;
  document.querySelector('.workbench').classList.add('workbench--focused');
  cronometro.reiniciar(DURACAO_POMODORO_SEGUNDOS);
  cronometro.iniciar();
}

async function pararSomAtual() {
  if (!pararSomAmbiente) return;
  const parar = pararSomAmbiente;
  pararSomAmbiente = null;
  focusSoundButton.textContent = 'Reproduzir som';
  try {
    await parar();
  } catch {
    focusStatus.textContent = 'Não foi possível parar o áudio ambiente.';
  }
}

async function encerrarModoFoco() {
  cronometro.pausar();
  cronometro.reiniciar(DURACAO_POMODORO_SEGUNDOS);
  await pararSomAtual();
  document.querySelector('.workbench').classList.remove('workbench--focused');
  focusScreen.hidden = true;
  render();
}

focusPauseButton.addEventListener('click', () => {
  if (cronometro.emAndamento) {
    cronometro.pausar();
    focusPauseButton.textContent = 'Retomar';
  } else if (cronometro.segundosRestantes > 0) {
    cronometro.iniciar();
    focusPauseButton.textContent = 'Pausar';
  }
});

focusResetButton.addEventListener('click', () => {
  cronometro.reiniciar(DURACAO_POMODORO_SEGUNDOS);
  cronometro.iniciar();
  focusPauseButton.textContent = 'Pausar';
  focusStatus.textContent = '';
});

focusStopButton.addEventListener('click', encerrarModoFoco);

focusSoundInput.addEventListener('change', async () => {
  await pararSomAtual();
  focusSoundButton.disabled = !focusSoundInput.value;
  focusStatus.textContent = '';
});

focusSoundButton.addEventListener('click', async () => {
  if (pararSomAmbiente) {
    await pararSomAtual();
    return;
  }
  if (!focusSoundInput.value) return;

  focusSoundButton.disabled = true;
  try {
    pararSomAmbiente = await iniciarSomAmbiente(focusSoundInput.value);
    focusSoundButton.textContent = 'Parar som';
    focusStatus.textContent = `Reproduzindo som de ${focusSoundInput.value}.`;
  } catch (error) {
    focusStatus.textContent = error.message;
  } finally {
    focusSoundButton.disabled = !focusSoundInput.value;
  }
});

energyFilterInput.addEventListener('change', render);

searchInput.addEventListener('input', render);
sortInput.addEventListener('change', render);
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    visualizacao = button.dataset.taskView;
    render();
  });
}

shareAppButton.addEventListener('click', async () => {
  const url = criarLinkDoApp(window.location.href);
  shareAppUrl.value = url;
  shareAppUrl.hidden = false;
  try {
    if (navigator.share) {
      await navigator.share({
        title: 'TodoLab',
        text: 'Link para abrir o TodoLab. As tarefas permanecem neste dispositivo.',
        url,
      });
      shareFeedback.textContent = 'Link do app compartilhado.';
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      shareFeedback.textContent = 'Link do app copiado. Ele não compartilha as tarefas.';
    } else {
      shareAppUrl.focus();
      shareAppUrl.select();
      shareFeedback.textContent = 'Copie o link selecionado. Ele abre o app, sem compartilhar as tarefas.';
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
    shareAppUrl.focus();
    shareAppUrl.select();
    shareFeedback.textContent = 'Não foi possível copiar automaticamente; copie o link selecionado.';
  }
});

function atualizarEstadoLocal() {
  localModeStatus.textContent = navigator.onLine
    ? 'Online · tarefas salvas neste dispositivo; sem sincronização remota.'
    : 'Offline · tarefas salvas neste dispositivo.';
}

window.addEventListener('online', atualizarEstadoLocal);
window.addEventListener('offline', atualizarEstadoLocal);
window.addEventListener('storage', (event) => {
  if (event.key !== null && event.key !== 'todolab:tarefas') return;
  store.recarregar();
  render();
});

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
  if (toggleAllCheckbox.checked) mostrarToastConclusao();
  else mostrarToastReabertura();
  render();
});

function formatarPrazo(prazo) {
  const [ano, mes, dia] = prazo.split('-');
  return `${dia}/${mes}/${ano}`;
}

function formatarTempo(tempo) {
  return tempo === null ? 'não definido' : `${tempo} h`;
}

document.getElementById('btn-export').addEventListener('click', () => {
  const tarefas = store.listar();
  if (tarefas.length === 0) {
    exibirErro('Não há tarefas cadastradas para exportar.');
    return;
  }

  const blob = new Blob([store.exportar()], { type: 'application/json' });
  let url;
  try {
    url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = `todolist-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    exibirSucesso('Arquivo de tarefas exportado.');
  } catch (error) {
    exibirErro(`Não foi possível exportar as tarefas: ${error.message}`);
  } finally {
    if (url) globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

const btnImportTrigger = document.getElementById('btn-import-trigger');
const inputImport = document.getElementById('input-import');
const feedbackMessage = document.getElementById('feedback-message');

btnImportTrigger.addEventListener('click', () => {
  inputImport.click();
});

inputImport.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  const tipoArquivo = typeof file.type === 'string' ? file.type : '';
  const formatoJson = tipoArquivo === 'application/json'
    || tipoArquivo.endsWith('+json')
    || /\.json$/i.test(file.name);
  if (!formatoJson) {
    exibirErro('Formato de arquivo inválido. Selecione um arquivo JSON.');
    inputImport.value = '';
    return;
  }

  try {
    store.importar(await file.text());
    arquivarTarefasAntigas();
    render();
    exibirSucesso('Tarefas importadas com sucesso!');
  } catch (error) {
    exibirErro(`Erro ao importar as tarefas: ${error.message}`);
  } finally {
    inputImport.value = '';
  }
});

const breakdownButton = document.querySelector('#copilot-breakdown');
const suggestButton = document.querySelector('#copilot-suggest');

breakdownButton.addEventListener('click', async () => {
  const dadosTarefa = obterDadosNovaTarefa();
  if (!dadosTarefa) return;

  breakdownButton.disabled = true;
  try {
    const endpoint = obterEndpointCopiloto();
    const resultado = typeof endpoint === 'string' && endpoint.trim()
      ? await consultarCopiloto('decompor', dadosTarefa.titulo, { endpoint })
      : decomporTarefaLocal(dadosTarefa.titulo);
    const tarefaPrincipal = store.adicionarComHorario(
      dadosTarefa.titulo,
      dadosTarefa.prioridade,
      dadosTarefa.prazo,
      dadosTarefa.horario,
      dadosTarefa.tempoEstimado,
    );
    if (!tarefaPrincipal) throw new Error('Não foi possível salvar a tarefa principal.');
    store.definirEnergia(tarefaPrincipal.id, dadosTarefa.energia);
    adicionarSubtarefasComDetalhes(
      tarefaPrincipal.id,
      resultado.subtarefas,
      dadosTarefa,
    );
    input.value = '';
    deadlineInput.value = '';
    estimatedTimeInput.value = '';
    mostrarToastAdicao();
    render();
    exibirSucesso(
      typeof endpoint === 'string' && endpoint.trim()
        ? 'Tarefa principal e subtarefas geradas pelo proxy de IA.'
        : 'Tarefa principal e subtarefas sugeridas localmente (sem IA).',
    );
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
      const endpoint = obterEndpointCopiloto();
      const sugestao = typeof endpoint === 'string' && endpoint.trim()
        ? await consultarCopiloto('sugerir', input.value, { endpoint })
        : sugerirTempoEPrioridadeLocal(input.value);
    priorityInput.value = sugestao.prioridade;
    estimatedTimeInput.value = String(sugestao.tempoEstimado);
      exibirSucesso(
        typeof endpoint === 'string' && endpoint.trim()
          ? 'Estimativa e prioridade sugeridas pelo proxy de IA.'
          : 'Estimativa e prioridade sugeridas localmente (sem IA).',
      );
  } catch (error) {
    exibirErro(error.message);
  } finally {
    suggestButton.disabled = false;
  }
});

retrospectivePeriod.addEventListener('change', () => {
  retrospectiveFeedback.textContent = '';
  retrospectiveOutput.hidden = true;
  retrospectiveText.textContent = '';
});

retrospectiveButton.addEventListener('click', async () => {
  retrospectiveOutput.hidden = true;
  retrospectiveFeedback.textContent = 'Verificando tarefas concluídas no período...';

  let historico;
  try {
    historico = montarHistoricoRetrospectiva(
      store.listar(),
      retrospectivePeriod.value,
    );
  } catch (error) {
    retrospectiveFeedback.textContent = error.message;
    return;
  }

  if (!temDadosSuficientesParaRetrospectiva(historico)) {
    const quantidade = historico.tarefas.length;
    const rotulo = quantidade === 1 ? 'tarefa concluída' : 'tarefas concluídas';
    retrospectiveFeedback.textContent = (
      `Há ${quantidade} ${rotulo} com horário e energia válidos neste período. `
      + 'Conclua pelo menos 2 tarefas ou escolha a semana para ampliar o recorte.'
    );
    return;
  }

  retrospectiveButton.disabled = true;
  retrospectivePeriod.disabled = true;
  retrospectiveFeedback.textContent = 'Analisando sua produtividade...';
  try {
    const endpoint = obterEndpointCopiloto();
    if (typeof endpoint !== 'string' || !endpoint.trim()) {
      retrospectiveTitle.textContent = retrospectivePeriod.value === 'dia'
        ? 'Retrospectiva local de hoje (sem IA)'
        : 'Retrospectiva local desta semana (sem IA)';
      retrospectiveText.textContent = gerarRetrospectivaLocal(historico);
      retrospectiveOutput.hidden = false;
      retrospectiveFeedback.textContent = 'Relatório local gerado. Configure o proxy para habilitar a análise por IA.';
      return;
    }

    const relatorio = await consultarRetrospectiva(historico, {
      endpoint,
    });
    retrospectiveTitle.textContent = retrospectivePeriod.value === 'dia'
      ? 'Retrospectiva de hoje'
      : 'Retrospectiva desta semana';
    retrospectiveText.textContent = relatorio;
    retrospectiveOutput.hidden = false;
    retrospectiveFeedback.textContent = 'Análise concluída.';
  } catch (error) {
    retrospectiveFeedback.textContent = error.message;
  } finally {
    retrospectiveButton.disabled = false;
    retrospectivePeriod.disabled = false;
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

function arquivarTarefasAntigas() {
  if (typeof store.archivarTarefasAntigas === 'function') {
    return store.archivarTarefasAntigas();
  }

  localModeStatus.textContent = (
    'Armazenamento legado: arquivamento automático está em modo de compatibilidade.'
  );
  const agora = new Date();
  const limite = agora.getTime() - (15 * 24 * 60 * 60 * 1000);
  const tarefas = store.listar();
  const antigas = tarefas.filter((tarefa) => (
    !tarefa.arquivadaEm && Date.parse(tarefa.atualizadaEm) < limite
  ));
  if (antigas.length === 0) return [];

  const idsAntigos = new Set(antigas.map((tarefa) => tarefa.id));
  const dataArquivamento = agora.toISOString();
  store.importar(JSON.stringify(tarefas.map((tarefa) => (
    idsAntigos.has(tarefa.id) ? { ...tarefa, arquivadaEm: dataArquivamento } : tarefa
  ))));
  return antigas.map((tarefa) => ({ ...tarefa, arquivadaEm: dataArquivamento }));
}

function adicionarSubtarefasComDetalhes(idTarefaPrincipal, titulos, dados) {
  const detalhes = {
    prazo: dados.prazo,
    energia: dados.energia,
    tempoEstimado: dados.tempoEstimado,
  };
  if (typeof store.adicionarSubtarefasComDetalhes === 'function') {
    return store.adicionarSubtarefasComDetalhes(idTarefaPrincipal, titulos, detalhes);
  }

  const subtarefas = store.adicionarSubtarefas(idTarefaPrincipal, titulos);
  if (subtarefas.length === 0) return [];

  const idsSubtarefas = new Set(subtarefas.map((tarefa) => tarefa.id));
  const indicePorId = new Map(subtarefas.map((tarefa, indice) => [tarefa.id, indice]));
  const estimativaPorTarefa = detalhes.tempoEstimado / subtarefas.length;
  const tarefas = store.listar().map((tarefa) => {
    const indice = indicePorId.get(tarefa.id);
    if (indice === undefined) return tarefa;
    return {
      ...tarefa,
      energia: detalhes.energia,
      prazo: detalhes.prazo,
      tempoEstimado: indice === subtarefas.length - 1
        ? detalhes.tempoEstimado - (estimativaPorTarefa * (subtarefas.length - 1))
        : estimativaPorTarefa,
    };
  });
  store.importar(JSON.stringify(tarefas));
  return store.listar().filter((tarefa) => idsSubtarefas.has(tarefa.id));
}

function editarTarefaComTodosOsDetalhes(
  id,
  titulo,
  prioridade,
  energia,
  prazo,
  tempoEstimado,
  tempoGasto,
) {
  if (typeof store.editarTarefaComTodosOsDetalhes === 'function') {
    return store.editarTarefaComTodosOsDetalhes(
      id,
      titulo,
      prioridade,
      energia,
      prazo,
      tempoEstimado,
      tempoGasto,
    );
  }

  const tarefas = store.listar();
  if (!tarefas.some((tarefa) => tarefa.id === id)) return false;
  const atualizadaEm = new Date().toISOString();
  store.importar(JSON.stringify(tarefas.map((tarefa) => (
    tarefa.id === id
      ? {
        ...tarefa,
        titulo: titulo.trim(),
        prioridade,
        energia,
        prazo,
        tempoEstimado,
        tempoGasto,
        atualizadaEm,
      }
      : tarefa
  ))));
  return true;
}

try {
  atualizarEstadoLocal();
  arquivarTarefasAntigas();
  render();
} catch (error) {
  exibirErro(`Não foi possível iniciar a lista de tarefas: ${error.message}`);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((error) => {
    localModeStatus.textContent = `Cache offline indisponível: ${error.message}`;
  });
}

setInterval(() => {
  if (arquivarTarefasAntigas().length > 0) render();
}, 60_000);