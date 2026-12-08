import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

// O postgres.exe iniciado pelo pg_ctl pode herdar pipes no Windows.
function executarPgCtl(executavel, argumentos, pastaBanco) {
  return new Promise((concluir, rejeitar) => {
    const processo = spawn(executavel, argumentos, { windowsHide: true, stdio: 'ignore' });
    const limite = setTimeout(() => {
      processo.kill();
      rejeitar(new Error('Tempo excedido ao executar pg_ctl. Confira ' + resolve(pastaBanco, 'postgres.log') + '.'));
    }, 35000);
    processo.once('error', err => {
      clearTimeout(limite);
      rejeitar(err);
    });
    processo.once('exit', (codigo, sinal) => {
      clearTimeout(limite);
      if (codigo === 0) concluir();
      else rejeitar(new Error(`pg_ctl ${argumentos[0]} encerrou com ${codigo ?? sinal}. Confira ${resolve(pastaBanco, 'postgres.log')}.`));
    });
  });
}
const servicos = ['cardapio', 'pedidos', 'producao', 'gateway'];

export async function prepararLocal({ pasta = '.dados-locais', porta = 8080, log = console.log } = {}) {
  const raiz = resolve(pasta);
  const pastaBanco = resolve(raiz, 'postgres');
  const arquivoSenhas = resolve(raiz, 'senhas.json');
  mkdirSync(raiz, { recursive: true });
  if (!existsSync(arquivoSenhas)) {
    const nomes = ['postgres', 'cardapio', 'pedidos', 'producao'];
    const senhas = Object.fromEntries(nomes.map(nome => [nome, randomBytes(24).toString('hex')]));
    writeFileSync(arquivoSenhas, JSON.stringify(senhas), { flag: 'wx', mode: 0o600 });
  }
  const senhas = JSON.parse(readFileSync(arquivoSenhas, 'utf8'));
  // Instalações da primeira versão não tinham um banco separado para Pedidos.
  if (!senhas.pedidos || !senhas.producao) {
    senhas.pedidos ||= randomBytes(24).toString('hex');
    senhas.producao ||= randomBytes(24).toString('hex');
    writeFileSync(arquivoSenhas, JSON.stringify(senhas), { mode: 0o600 });
  }
  const db = new EmbeddedPostgres({
    databaseDir: pastaBanco, user: 'postgres', password: senhas.postgres, port: porta + 4,
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'unix_socket_directories='],
    onLog: mensagem => log('postgres', String(mensagem)), onError: mensagem => log('postgres', String(mensagem))
  });
  const pgCtlWindows = process.platform === 'win32'
    ? (await import('@embedded-postgres/windows-x64')).pg_ctl
    : null;
  const urlBanco = nome => `postgresql://${nome}:${senhas[nome]}@127.0.0.1:${porta + 4}/${nome}`;
  const portas = { gateway: porta, cardapio: porta + 1, pedidos: porta + 2, producao: porta + 3 };
  const url = nome => 'http://127.0.0.1:' + portas[nome];
  const processos = new Map();
  const tokenEventos = process.env.AMQP_URL ? '' : randomBytes(24).toString('hex');
  let bancoAtivo = false;
  let inicializacaoBanco = null;

  async function iniciarBanco() {
    if (!existsSync(resolve(pastaBanco, 'PG_VERSION'))) await db.initialise();
    inicializacaoBanco = pgCtlWindows
      ? executarPgCtl(pgCtlWindows, [
        'start', '-D', pastaBanco, '-w', '-t', '25',
        '-l', resolve(raiz, 'postgres.log'), '-o', `-p ${porta + 4} -c listen_addresses=127.0.0.1`
      ], raiz)
      : db.start();
    try {
      await inicializacaoBanco;
      bancoAtivo = true;
    } finally {
      inicializacaoBanco = null;
    }
  }

  async function pararBanco() {
    await inicializacaoBanco?.catch(() => {});
    if (bancoAtivo) {
      if (pgCtlWindows) {
        await executarPgCtl(pgCtlWindows, ['stop', '-D', pastaBanco, '-m', 'fast', '-w', '-t', '25'], raiz);
      } else {
        await db.stop();
      }
      bancoAtivo = false;
    }
  }

  async function iniciarEsquemas() {
    const admin = new pg.Client({ connectionString: urlBanco('postgres') });
    await admin.connect();
    try {
      for (const nome of ['cardapio', 'pedidos', 'producao']) {
        const papel = await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [nome]);
        if (!papel.rowCount) {
          // O papel vem da lista fixa e a senha é hexadecimal, gerada no primeiro uso.
          const senha = senhas[nome];
          if (!/^[0-9a-f]{48}$/.test(senha)) throw new Error('Credencial local inválida.');
          await admin.query(`CREATE ROLE ${nome} LOGIN PASSWORD '${senha}'`);
        }
        const banco = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [nome]);
        if (!banco.rowCount) await admin.query(`CREATE DATABASE ${nome} OWNER ${nome}`);
        await admin.query(`REVOKE ALL ON DATABASE ${nome} FROM PUBLIC`);
        const dono = new pg.Client({ connectionString: urlBanco(nome) });
        await dono.connect();
        try {
          const { rows: [estado] } = await dono.query('SELECT to_regclass($1) AS tabela', [
            nome === 'cardapio' ? 'produtos' : nome === 'pedidos' ? 'pedidos' : 'producao_pedidos'
          ]);
          if (!estado.tabela) await dono.query('BEGIN;\n' + readFileSync(resolve('database', nome + '.sql'), 'utf8') + '\nCOMMIT;');
          if (nome === 'cardapio') await dono.query(readFileSync(resolve('database', 'cardapio_reservas.sql'), 'utf8'));
          if (nome === 'pedidos') await dono.query(readFileSync(resolve('database', 'pedidos_eventos.sql'), 'utf8'));
        } finally {
          await dono.end();
        }
      }
    } finally {
      await admin.end();
    }
  }

  function ligar(nome) {
    if (processos.has(nome)) throw new Error(nome + ' já iniciado.');
    const arquivo = nome === 'gateway' ? 'gateway/index.js' : 'services/' + nome + '/index.js';
    const filho = spawn(process.execPath, [arquivo], {
      env: {
        ...process.env, PORT: String(portas[nome]), BIND_HOST: '127.0.0.1', 
        DATABASE_URL: nome === 'gateway' ? '' : urlBanco(nome),
        CARDAPIO_URL: url('cardapio'), PEDIDOS_URL: url('pedidos'),
        PRODUCAO_URL: url('producao'),
        EVENTO_LOCAL_TOKEN: tokenEventos,
        AMQP_URL: process.env.AMQP_URL || 'amqp://cantina_local:cantina_local_123@127.0.0.1:5672'
      },
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
    });
    processos.set(nome, filho);
    filho.stdout.on('data', dados => log(nome, dados.toString()));
    filho.stderr.on('data', dados => log(nome, dados.toString()));
    filho.once('error', err => log(nome, err.message));
    filho.once('close', () => processos.delete(nome));
  }

  async function parar(nome) {
    const filho = processos.get(nome);
    if (!filho) return;
    const terminou = new Promise(concluir => filho.once('close', concluir));
    filho.kill();
    await terminou;
  }

  async function pararTodos() {
    await Promise.all(servicos.map(parar));
    await pararBanco();
  }

  async function subirServicos(podeLigar = () => true) {
    if (!podeLigar()) return;
    for (const nome of servicos) ligar(nome);
    for (let tentativa = 0; tentativa < 50 && podeLigar(); tentativa++) {
      const prontos = await Promise.all(servicos.map(async nome => {
        const filho = processos.get(nome);
        if (!filho?.pid || filho.exitCode !== null || filho.signalCode !== null) {
          throw new Error('Falha ao iniciar ' + nome + '. Confira as mensagens acima e a porta ' + portas[nome] + '.');
        }
        try { return (await fetch(url(nome) + '/health', { signal: AbortSignal.timeout(600) })).ok; }
        catch { return false; }
      }));
      if (prontos.every(Boolean)) return;
      await esperar(250);
    }
    if (podeLigar()) throw new Error('Os serviços não iniciaram. Confira as mensagens acima e as portas usadas.');
  }

  const ambiente = { iniciarBanco, iniciarEsquemas, subirServicos, pararTodos, parar, ligar, processos, url, urlBanco };
  return ambiente;
}
