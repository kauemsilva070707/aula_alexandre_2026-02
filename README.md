# TodoLab — Equipe ___

> Repositório da disciplina **Gestão e Qualidade de Software (0006960)** — USJT 2026/2
> Prof. Alexandre Barbosa

| | |
|---|---|
| **Fábrica de software** | |
| **Integrantes** | |
| **Produto publicado** | https://\<usuario>.github.io/\<repositorio>/ |
| **Project (board)** | |
| **Revisão e Homologação** | Prof. Alexandre Barbosa |

---

## Objetivo

Nesta disciplina vocês **não são os programadores**.

Vocês são a **squad de qualidade** de um produto. Quem escreve o código é uma **fábrica de software terceirizada** — o GitHub Copilot, no Visual Studio Code. Ela é rápida, ela é barata, e ela **não é confiável**: faz exatamente o que está escrito na especificação, e decide sozinha tudo o que a equipe esquecer de escrever.

O trabalho da squad é o que sobra quando escrever código deixa de ser o gargalo: especificar sem ambiguidade, testar antes, revisar de verdade, medir, decidir se libera ou não, e responder pelo produto entregue.

> A IA escreve o código em trinta segundos.
> Quem garante que ele presta é a equipe — e isso leva o semestre inteiro.

Cada Issue, Pull Request, revisão e decisão de merge deste repositório é também **evidência da A3**: o dossiê da disciplina não se escreve na última semana, é o rastro que a squad deixa aula a aula.

## O produto

Um gerenciador de tarefas no estilo TodoMVC, em JavaScript puro, sem dependências externas. Ele chega até vocês **incompleto e sem teste automatizado nenhum** — porque é assim que software chega na vida real.

**Funciona hoje:** adicionar tarefas com descrição, prazo máximo e estimativa de tempo obrigatórios, além de prioridade e energia; listar, editar todos os campos, concluir individualmente ou em lote, remover tarefas concluídas em lote, buscar por nome, filtrar por status/energia, ordenar por prioridade ou pelo prazo mais próximo, usar o Modo Foco Pomodoro com sons ambientes e revisar tarefas antigas no Cemitério. O tempo gasto pode ser preenchido posteriormente. Os dados são persistidos no navegador (`localStorage`).

Tarefas sem atualização por mais de 15 dias são arquivadas, nunca descartadas automaticamente. O Cemitério oferece reativação e descarte com confirmação. Tarefas legadas sem data conhecida recebem a data da migração como última atualização.

**Ainda não existe:** seleção em massa, acessibilidade aprofundada e tratamento de erro — cada um desses vira uma rodada da disciplina.

## Como a equipe começa

1. Confirmem que este repositório foi criado com **Use this template** e renomeado combinando com o professor.
2. Adicionem todos os integrantes como colaboradores (Settings → Collaborators).
3. Clonem o repositório ou abram a pasta no VS Code.
4. Preencham o cabeçalho deste README com o nome da fábrica e os integrantes.
5. Preencham `docs/rodizio.md` com os papéis da rodada.
6. Rodem os comandos abaixo e confirmem que o workflow **Quality Gate 0** aparece verde na aba **Actions** do repositório.
7. Criem o GitHub Project da fábrica (ver a atividade da aula em andamento).

## Começo rápido

Requisito: Node.js 20 ou superior. Não há dependências externas nem etapa de instalação.

```bash
npm run dev
```

Abra `http://localhost:4173`. Para executar o quality gate local:

```bash
npm run check
```

Para executar os testes unitários das regras de negócio:

```bash
npm test
```

### Configuração do Co-Piloto

Os recursos de IA podem usar um endpoint de proxy configurado em `meta[name="todolab-copilot-endpoint"]` (ou `globalThis.TODOLAB_COPILOT_ENDPOINT`). O proxy deve aceitar `POST` com `{ "acao": "decompor" | "sugerir", "titulo": "..." }`. Para `decompor`, responda `{ "subtarefas": ["..."] }`; para `sugerir`, `{ "tempoEstimado": 1.5, "prioridade": "alta" | "media" | "baixa" }`. Sem proxy, subtarefas, prioridade e tempo são sugeridos por regras locais determinísticas, identificadas na interface como “sem IA”. Subtarefas locais herdam prazo, prioridade e energia da tarefa principal e dividem igualmente a estimativa total. A retrospectiva também é local e heurística sem proxy; ela exige pelo menos duas tarefas concluídas com horário de conclusão e energia válidos. Tarefas legadas sem data real de conclusão não entram no relatório. Com proxy, a retrospectiva envia `{ "acao": "retrospectiva", "periodo": "dia" | "semana", "inicio": "...", "fim": "...", "tarefas": [{ "titulo": "...", "concluidaEm": "...", "prioridade": "alta" | "media" | "baixa", "energia": "alta" | "media" | "baixa", "tempoGasto": 1.5 }] }` e espera `{ "relatorio": "..." }`. Prioridade (importância) e energia (nível necessário para executar) são campos independentes; ambos são registrados no momento da conclusão. O período semanal vai de segunda-feira a segunda-feira (fim exclusivo), no fuso local do usuário. Só os dados do período são enviados após o usuário acionar a análise. A chave do provedor de IA deve permanecer no proxy, nunca no navegador; falhas/timeout de um proxy configurado exibem mensagem amigável e permitem tentar novamente.

O mesmo gate (`lint` + `build`) roda no GitHub Actions em cada `push` e pull request — é o workflow **Quality Gate 0**, em `.github/workflows/quality-gate.yml`.

### Visualizações e uso offline local

As tarefas podem ser exibidas em Lista, Kanban (arraste cartões entre pendentes e concluídas) e Calendário (agrupado por prazo). O service worker mantém o shell do app disponível offline após a primeira visita; alterações continuam sendo gravadas no `localStorage` deste navegador.

O botão de compartilhar envia ou copia somente a URL pública do app. Como este repositório não possui backend de colaboração, a URL não é um convite de uso único, não transmite tarefas entre dispositivos, não exibe autoria compartilhada e não sincroniza alterações com um servidor ao reconectar. Para isso, é necessário implantar um backend com WebSockets e armazenamento compartilhado.

## Papéis da fábrica

As responsabilidades da rodada devem ser distribuídas pela equipe conforme sua composição real, usando os nomes da planilha oficial da UC. Em equipes com quatro integrantes, responsabilidades de apoio podem ser acumuladas; o controle essencial é manter autor, revisor e responsável pela liberação como pessoas distintas quando houver merge.

| Papel | Decisão pela qual responde | Restrição |
|---|---|---|
| Tech Lead / Analista de Requisitos | O pedido está claro o suficiente para iniciar? | Não aprova o próprio PR |
| QA Engineer | Há evidência de que cada critério foi atendido? | Não aceita sem evidência independente |
| Code Reviewer | A alteração pode ser tecnicamente aprovada? | Não aprova sem ler Issue e diff e comentar |
| Release/DevOps Manager | Existem condições para integrar à `main`? | Não faz merge com portão aberto |
| Documentation & Metrics Analyst | A rodada está rastreável? | — |
| Test Analyst / Product Validator | O comportamento esperado foi realmente observado? | Não aprova sem evidência reproduzível |

Autor do PR, Code Reviewer e Release/DevOps Manager precisam ser pessoas diferentes em toda rodada. Registrem quem ocupa cada papel em `docs/rodizio.md`.

## Fluxo obrigatório de cada rodada

1. Abram uma Issue via formulário guiado (`.github/ISSUE_TEMPLATE/demanda-todolab.yml`) e estabeleçam critérios verificáveis no formato Dado / Quando / Então (BDD).
2. Criem uma branch pequena e relacionada à Issue (`feature/issue-NN-descricao`).
3. Usem o GitHub Copilot no VS Code para gerar a implementação, fornecendo o contexto e os critérios já aprovados pela equipe.
4. Registrem o diálogo com a fábrica em `docs/prompts/ISSUE-NN.md`.
5. Executem `npm run check` e confiram o `git diff` antes de comitar.
6. Abram um Pull Request com `Closes #NN` (o template já vem em `.github/pull_request_template.md`).
7. Aguardem o GitHub Actions (Quality Gate 0) e obtenham revisão substantiva de uma pessoa diferente do autor.
8. Façam merge somente com evidência suficiente; a auditoria e governança da squad são avaliadas diretamente pelo histórico nativo da plataforma GitHub (Issues, Commits, Pull Requests e Actions).

## Regras que não se negociam

1. **A equipe especifica antes de acionar a fábrica.** Sem Issue com critério, não existe prompt.
2. **Ninguém aprova o próprio Pull Request.**
3. **Todo diálogo com o Copilot é registrado** em `docs/prompts/`. Código sem registro não conta como evidência.
4. **A equipe responde pelo que faz merge.** "Foi a IA que escreveu" não é justificativa técnica.
5. **A esteira só endurece.** Um portão de qualidade, uma vez ligado, não volta a ser desligado.

## Estrutura

```
├── src/
│   ├── app.js            # apresentação / DOM
│   ├── store.js          # regra de negócio — candidata natural a teste unitário
│   └── styles.css
├── tests/                 # testes unitários das regras de negócio
├── scripts/               # dev, lint e build — sem dependências externas
├── docs/
│   ├── prompts/           # diálogo com a fábrica, rodada a rodada (ISSUE-NN.md)
│   ├── qualidade/         # checklists de DoR e inspeção de código
│   └── rodizio.md         # quem ocupou qual papel em cada aula
├── .github/
│   ├── workflows/quality-gate.yml
│   ├── ISSUE_TEMPLATE/
│   │   ├── demanda-todolab.yml
│   │   └── defeito-bug.yml
│   └── pull_request_template.md
├── index.html
└── package.json
```

`tests/` e `e2e/` ainda não existem. Os testes automatizados começam na Aula 06; a estrutura e os comandos serão criados quando houver pré-requisitos reais.

## A esteira de qualidade

Cada nível é um portão novo no CI, ligado na aula indicada. Marquem ✅ conforme forem ligados — nunca desliguem um já marcado.

| Nível | Aula | Portão | Estado |
|---:|---:|---|:---:|
| 0 | 03 | `lint` + `build` (Quality Gate 0) | ✅ |
| 1 | 04 | template de PR + 1 aprovação de terceiro | ⬜ |
| 2 | 06 | testes de aceitação no CI (`test:acceptance`) | ⬜ |
| 3 | 10 | cobertura mínima de 60% | ⬜ |
| 4 | 10 | `guard-tests` (separação de responsabilidades) | ⬜ |
| 5 | 11 | testes E2E com Playwright | ⬜ |
| 6 | 11 | branch protection na `main` | ⬜ |
| 7 | 12 | commits convencionais + release | ⬜ |
| 8 | 12 | resumo de métricas no Pull Request | ⬜ |

> A equipe assina o que faz merge. "A IA escreveu" não é justificativa técnica.
