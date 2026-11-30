export const DURACAO_POMODORO_SEGUNDOS = 25 * 60;

export function formatarContagemFoco(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) {
    throw new Error('O tempo do cronômetro deve ser um número não negativo.');
  }
  const tempoInteiro = Math.floor(segundos);
  const minutos = Math.floor(tempoInteiro / 60);
  const segundosRestantes = tempoInteiro % 60;
  return `${String(minutos).padStart(2, '0')}:${String(segundosRestantes).padStart(2, '0')}`;
}

export class CronometroFoco {
  constructor({
    duracaoSegundos = DURACAO_POMODORO_SEGUNDOS,
    aoAtualizar = () => {},
    aoConcluir = () => {},
    agora = () => Date.now(),
    agendar = (callback) => setInterval(callback, 1000),
    cancelar = (id) => clearInterval(id),
  } = {}) {
    if (!Number.isInteger(duracaoSegundos) || duracaoSegundos <= 0) {
      throw new Error('A duração do foco deve ser um inteiro positivo.');
    }
    this.duracaoSegundos = duracaoSegundos;
    this.aoAtualizar = aoAtualizar;
    this.aoConcluir = aoConcluir;
    this.agora = agora;
    this.agendar = agendar;
    this.cancelar = cancelar;
    this.segundosRestantes = duracaoSegundos;
    this.fimEm = null;
    this.intervalo = null;
  }

  get emAndamento() {
    return this.intervalo !== null;
  }

  iniciar() {
    if (this.emAndamento || this.segundosRestantes === 0) return false;
    this.fimEm = this.agora() + this.segundosRestantes * 1000;
    this.intervalo = this.agendar(() => this.atualizar());
    this.aoAtualizar(this.segundosRestantes);
    return true;
  }

  pausar() {
    if (!this.emAndamento) return false;
    this.segundosRestantes = this.calcularRestante();
    this.cancelar(this.intervalo);
    this.intervalo = null;
    this.fimEm = null;
    this.aoAtualizar(this.segundosRestantes);
    if (this.segundosRestantes === 0) this.aoConcluir();
    return true;
  }

  reiniciar(duracaoSegundos = this.duracaoSegundos) {
    if (!Number.isInteger(duracaoSegundos) || duracaoSegundos <= 0) {
      throw new Error('A duração do foco deve ser um inteiro positivo.');
    }
    if (this.emAndamento) this.cancelar(this.intervalo);
    this.intervalo = null;
    this.fimEm = null;
    this.segundosRestantes = duracaoSegundos;
    this.aoAtualizar(this.segundosRestantes);
  }

  atualizar() {
    if (!this.emAndamento) return;
    this.segundosRestantes = this.calcularRestante();
    this.aoAtualizar(this.segundosRestantes);
    if (this.segundosRestantes !== 0) return;
    this.cancelar(this.intervalo);
    this.intervalo = null;
    this.fimEm = null;
    this.aoConcluir();
  }

  calcularRestante() {
    return Math.max(0, Math.ceil((this.fimEm - this.agora()) / 1000));
  }
}

function definirEnvelope(ganho, inicio, duracao, pico) {
  ganho.gain.setValueAtTime(0.0001, inicio);
  ganho.gain.exponentialRampToValueAtTime(pico, inicio + 0.012);
  ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
}

function tocarNota(contexto, frequencia, inicio, duracao, amplitude, tipo = 'triangle') {
  const oscilador = contexto.createOscillator();
  const filtro = contexto.createBiquadFilter();
  const ganho = contexto.createGain();
  oscilador.type = tipo;
  oscilador.frequency.setValueAtTime(frequencia, inicio);
  filtro.type = 'lowpass';
  filtro.frequency.setValueAtTime(1500, inicio);
  definirEnvelope(ganho, inicio, duracao, amplitude);
  oscilador.connect(filtro);
  filtro.connect(ganho);
  ganho.connect(contexto.destination);
  oscilador.start(inicio);
  oscilador.stop(inicio + duracao + 0.02);
}

function tocarRuido(contexto, buffer, inicio, duracao, amplitude, frequencia, tipoFiltro) {
  const fonte = contexto.createBufferSource();
  const filtro = contexto.createBiquadFilter();
  const ganho = contexto.createGain();
  fonte.buffer = buffer;
  filtro.type = tipoFiltro;
  filtro.frequency.setValueAtTime(frequencia, inicio);
  definirEnvelope(ganho, inicio, duracao, amplitude);
  fonte.connect(filtro);
  filtro.connect(ganho);
  ganho.connect(contexto.destination);
  fonte.start(inicio, Math.random() * Math.max(0, buffer.duration - duracao));
  fonte.stop(inicio + duracao + 0.02);
}

function iniciarLoFi(contexto) {
  const batida = 60 / 72;
  const subdivisao = batida / 2;
  const acordes = [
    [261.63, 329.63, 392, 493.88],
    [220, 261.63, 329.63, 392],
    [174.61, 220, 261.63, 329.63],
    [196, 246.94, 293.66, 349.23],
  ];
  const baixos = [65.41, 55, 43.65, 49];
  const ruido = contexto.createBuffer(1, contexto.sampleRate * 2, contexto.sampleRate);
  const amostras = ruido.getChannelData(0);
  const intervaloEstalo = Math.max(1, Math.floor(contexto.sampleRate * 0.35));
  const duracaoEstalo = Math.max(1, Math.floor(contexto.sampleRate * 0.004));
  for (let indice = 0; indice < amostras.length; indice += intervaloEstalo) {
    if (Math.random() < 0.45) continue;
    for (let quadro = 0; quadro < duracaoEstalo && indice + quadro < amostras.length; quadro += 1) {
      amostras[indice + quadro] = (Math.random() * 2 - 1) * (1 - quadro / duracaoEstalo);
    }
  }
  const ruidoPercussao = contexto.createBuffer(
    1,
    Math.max(1, Math.floor(contexto.sampleRate * 0.25)),
    contexto.sampleRate,
  );
  const amostrasPercussao = ruidoPercussao.getChannelData(0);
  for (let indice = 0; indice < amostrasPercussao.length; indice += 1) {
    amostrasPercussao[indice] = Math.random() * 2 - 1;
  }

  const textura = contexto.createBufferSource();
  const filtroTextura = contexto.createBiquadFilter();
  const volumeTextura = contexto.createGain();
  textura.buffer = ruido;
  textura.loop = true;
  filtroTextura.type = 'lowpass';
  filtroTextura.frequency.setValueAtTime(5500, contexto.currentTime);
  volumeTextura.gain.setValueAtTime(0.035, contexto.currentTime);
  textura.connect(filtroTextura);
  filtroTextura.connect(volumeTextura);
  volumeTextura.connect(contexto.destination);
  textura.start(contexto.currentTime);

  let passo = 0;
  let proximoTempo = contexto.currentTime + 0.05;
  const agendarPassos = () => {
    const tempoAtual = contexto.currentTime;
    if (proximoTempo < tempoAtual - subdivisao) {
      const passosPerdidos = Math.floor((tempoAtual - proximoTempo) / subdivisao);
      passo += passosPerdidos;
      proximoTempo += passosPerdidos * subdivisao;
    }

    while (proximoTempo < contexto.currentTime + 0.12) {
      const passoNoCiclo = passo % 32;
      const compasso = Math.floor(passoNoCiclo / 8);
      const tempoNoCompasso = Math.floor((passoNoCiclo % 8) / 2);
      const contratempo = passoNoCiclo % 2 === 1;
      const tempoNota = proximoTempo;
      const acorde = acordes[compasso];

      const chimbal = contexto.createBufferSource();
      const filtroChimbal = contexto.createBiquadFilter();
      const volumeChimbal = contexto.createGain();
      chimbal.buffer = ruidoPercussao;
      filtroChimbal.type = 'highpass';
      filtroChimbal.frequency.setValueAtTime(6500, tempoNota);
      definirEnvelope(volumeChimbal, tempoNota, 0.035, contratempo ? 0.012 : 0.007);
      chimbal.connect(filtroChimbal);
      filtroChimbal.connect(volumeChimbal);
      volumeChimbal.connect(contexto.destination);
      chimbal.start(
        tempoNota,
        Math.random() * Math.max(0, ruidoPercussao.duration - 0.05),
      );
      chimbal.stop(tempoNota + 0.05);

      if (!contratempo) {
        if (tempoNoCompasso === 0 || tempoNoCompasso === 2) {
          const bumbo = contexto.createOscillator();
          const volumeBumbo = contexto.createGain();
          bumbo.type = 'sine';
          bumbo.frequency.setValueAtTime(120, tempoNota);
          bumbo.frequency.exponentialRampToValueAtTime(48, tempoNota + 0.14);
          definirEnvelope(volumeBumbo, tempoNota, 0.18, 0.14);
          bumbo.connect(volumeBumbo);
          volumeBumbo.connect(contexto.destination);
          bumbo.start(tempoNota);
          bumbo.stop(tempoNota + 0.2);
        }
        if (tempoNoCompasso === 1 || tempoNoCompasso === 3) {
          tocarRuido(contexto, ruidoPercussao, tempoNota, 0.13, 0.045, 1800, 'bandpass');
        }
        if (tempoNoCompasso === 0) {
          for (const frequencia of acorde) {
            tocarNota(contexto, frequencia, tempoNota, batida * 3.7, 0.009, 'sine');
          }
        }
        if (tempoNoCompasso === 0 || tempoNoCompasso === 2) {
          tocarNota(contexto, baixos[compasso], tempoNota, 0.32, 0.075, 'sine');
        }
        tocarNota(
          contexto,
          acorde[(tempoNoCompasso + compasso) % acorde.length],
          tempoNota,
          0.28,
          0.035,
        );
      }

      passo += 1;
      proximoTempo += subdivisao;
    }
  };
  agendarPassos();
  const temporizador = setInterval(agendarPassos, 25);
  return () => clearInterval(temporizador);
}

export async function iniciarSomAmbiente(
  tipo,
  AudioContextConstructor = globalThis.AudioContext ?? globalThis.webkitAudioContext,
) {
  if (!['chuva', 'lofi'].includes(tipo)) {
    throw new Error('Selecione um som ambiente válido.');
  }
  if (typeof AudioContextConstructor !== 'function') {
    throw new Error('Este navegador não oferece suporte a áudio ambiente.');
  }

  let contexto;
  let cancelarSequenciador = () => {};
  try {
    contexto = new AudioContextConstructor();
    await contexto.resume();
    if (contexto.state === 'suspended') throw new Error('Áudio bloqueado pelo navegador.');

    if (tipo === 'chuva') {
      const buffer = contexto.createBuffer(1, contexto.sampleRate * 2, contexto.sampleRate);
      const dados = buffer.getChannelData(0);
      for (let indice = 0; indice < dados.length; indice += 1) {
        dados[indice] = Math.random() * 2 - 1;
      }

      const ruido = contexto.createBufferSource();
      const filtro = contexto.createBiquadFilter();
      const volume = contexto.createGain();
      ruido.buffer = buffer;
      ruido.loop = true;
      filtro.type = 'lowpass';
      filtro.frequency.value = 900;
      volume.gain.value = 0.08;
      ruido.connect(filtro);
      filtro.connect(volume);
      volume.connect(contexto.destination);
      ruido.start();
    } else {
      cancelarSequenciador = iniciarLoFi(contexto);
    }

    return async () => {
      cancelarSequenciador();
      await contexto.close();
    };
  } catch (error) {
    let causa = error;
    cancelarSequenciador();
    try {
      await contexto?.close();
    } catch (erroAoFechar) {
      causa = new AggregateError([error, erroAoFechar], 'Falha ao liberar o contexto de áudio.');
    }
    throw new Error(
      'O navegador bloqueou o áudio. Tente reproduzir novamente pelo botão.',
      { cause: causa },
    );
  }
}
