import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { geraMemorandoTecnicoChamado, getGeminiTelemetry, respondeCidade, traduzParecerParaCidadao } from './geminiService';
import { SECRETARIAS_CONFIG, secretarias, type Secretaria } from '../../shared/secretarias';
import {
  createTicket,
  findCitizenTicket,
  findCitizenTickets,
  findAuthorizedEmployee,
  getTicketById,
  getTicketCounts,
  listTickets,
  type AuthorizedEmployee,
  type TicketStatus,
  updateTicketNotes,
  updateTicketStatus,
} from './sharedStore';

const app = express();
const PORT = process.env.PORT || 3001;
const FILE_PATH = path.join(__dirname, 'usuarios.json');
const uploadDirectory = path.join(process.cwd(), 'data', 'uploads');
const lookupKeyPath = path.join(process.cwd(), 'data', '.citizen-lookup-key');
const lookupKey = loadLookupKey();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const acceptedType = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    if (!acceptedType) {
      callback(new Error('Envie uma imagem JPG, PNG ou WEBP.'));
      return;
    }
    callback(null, true);
  },
});
const ticketClients = new Map<express.Response, Secretaria | undefined>();
const citizenSessions = new Map<string, string>();
const staffSessions = new Map<string, AuthorizedEmployee>();
const ticketStatuses: TicketStatus[] = ['solicitacoes', 'analise', 'manutencao', 'finalizado'];

app.use(cors());
app.use(express.json());
app.use(
  '/api/evidencias',
  requireAuthorizedStaff,
  (req, res, next) => {
    const operator = getStaffSession(req);
    const filename = path.basename(req.path);
    const ticket = listTickets().find((item) => item.evidencia?.filename === filename);
    if (!operator || !ticket || ticket.secretaria !== operator.secretaria) {
      return res.status(404).json({ error: 'Evidência não encontrada.' });
    }
    return next();
  },
  express.static(uploadDirectory, { index: false, maxAge: '1h' }),
);

const lerUsuarios = () => {
  if (!fs.existsSync(FILE_PATH)) {
    fs.writeFileSync(FILE_PATH, JSON.stringify([], null, 2));
  }

  const dados = fs.readFileSync(FILE_PATH, 'utf-8');
  return JSON.parse(dados);
};

const salvarUsuarios = (usuarios: any[]) => {
  fs.writeFileSync(FILE_PATH, JSON.stringify(usuarios, null, 2));
};

function validarCPF(cpf: string): boolean {
  const limpo = cpf.replace(/\D/g, '');
  if (limpo.length !== 11 || /^(\d)\1{10}$/.test(limpo)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(limpo.charAt(i)) * (10 - i);
  let resto = 11 - (soma % 11);
  const digito1 = resto > 9 ? 0 : resto;

  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(limpo.charAt(i)) * (11 - i);
  resto = 11 - (soma % 11);
  const digito2 = resto > 9 ? 0 : resto;

  return parseInt(limpo.charAt(9)) === digito1 && parseInt(limpo.charAt(10)) === digito2;
}

app.get('/', (req, res) => {
  res.json({ status: 'Servidor funcionando!', app: 'Cabo Frio Digital', database: 'mock-shared-json' });
});

function requireCitizenSession(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = req.header('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !citizenSessions.has(token)) {
    return res.status(401).json({ error: 'Entre na sua conta para enviar um chamado.' });
  }
  return next();
}

app.get('/api/chamados/meus', requireCitizenSession, (req, res) => {
  const token = req.header('Authorization')?.replace(/^Bearer\s+/i, '');
  const sessionCpf = token ? citizenSessions.get(token) : undefined;
  if (!sessionCpf) {
    return res.status(401).json({ error: 'Entre na sua conta para consultar seus chamados.' });
  }

  const requestedCpf = typeof req.query.cpf === 'string' ? req.query.cpf.replace(/\D/g, '') : '';
  if (requestedCpf && (!validarCPF(requestedCpf) || requestedCpf !== sessionCpf)) {
    return res.status(403).json({ error: 'A consulta só pode exibir chamados vinculados à sua conta.' });
  }

  const protocol = typeof req.query.protocolo === 'string' ? req.query.protocolo.trim() : '';
  const chamados = findCitizenTickets(hashLookupDocument(sessionCpf))
    .filter((ticket) => !protocol || ticket.id.toLowerCase() === protocol.toLowerCase())
    .map(toCitizenTicket);
  return res.json({ chamados });
});

app.post('/api/chamados', requireCitizenSession, upload.single('arquivo'), async (req, res) => {
  const { distrito, bairro, rua, referencia, ocorrencia, observacao, numeroLuminaria, placa_veiculo, linha_onibus, praia_orla } = req.body;
  if (req.body.secretaria !== undefined && !isSecretaria(req.body.secretaria)) {
    return res.status(400).json({ error: 'Secretaria inválida. Use iluminacao, mobilidade ou zeladoria.' });
  }
  const secretaria: Secretaria = req.body.secretaria ?? 'iluminacao';
  const validOccurrences = SECRETARIAS_CONFIG[secretaria].occurrences.map((item) => item.value);
  const sessionToken = req.header('Authorization')?.replace(/^Bearer\s+/i, '');
  const sessionCpf = sessionToken ? citizenSessions.get(sessionToken) : undefined;

  if (!sessionCpf || !validarCPF(sessionCpf)) {
    return res.status(401).json({ error: 'Entre na sua conta para enviar um chamado.' });
  }
  if (
    !['1', '2', '3'].includes(distrito) ||
    typeof bairro !== 'string' ||
    !bairro.trim() ||
    typeof rua !== 'string' ||
    !rua.trim() ||
    typeof referencia !== 'string' ||
    !referencia.trim() ||
    !validOccurrences.includes(ocorrencia)
  ) {
    return res.status(400).json({ error: 'Os dados do chamado estão incompletos ou inválidos.' });
  }

  let savedFilename: string | null = null;
  try {
    let evidencia: { filename: string; mimeType: string; size: number; url: string } | undefined;
    if (req.file) {
      const image = inspectImage(req.file.buffer);
      if (!image) {
        return res.status(400).json({ error: 'O conteúdo enviado não corresponde a uma imagem JPG, PNG ou WEBP válida.' });
      }

      const filename = `${randomUUID()}.${image.extension}`;
      await fs.promises.mkdir(uploadDirectory, { recursive: true });
      await fs.promises.writeFile(path.join(uploadDirectory, filename), req.file.buffer, { flag: 'wx' });
      savedFilename = filename;
      evidencia = {
        filename,
        mimeType: image.mimeType,
        size: req.file.size,
        url: `/api/evidencias/${filename}`,
      };
    }

    const ticket = createTicket({
      secretaria,
      distrito,
      bairro: bairro.trim(),
      rua: rua.trim(),
      referencia: referencia.trim(),
      numeroLuminaria: secretaria === 'iluminacao' && typeof numeroLuminaria === 'string' ? numeroLuminaria.trim().slice(0, 50) || undefined : undefined,
      placa_veiculo: typeof placa_veiculo === 'string' ? placa_veiculo.trim().slice(0, 20) || undefined : undefined,
      linha_onibus: typeof linha_onibus === 'string' ? linha_onibus.trim().slice(0, 50) || undefined : undefined,
      praia_orla: typeof praia_orla === 'string' ? praia_orla.trim().slice(0, 80) || undefined : undefined,
      documentoHash: hashLookupDocument(sessionCpf),
      documentoMascarado: `•••• ${sessionCpf.slice(-4)}`,
      ocorrencia,
      observacao: typeof observacao === 'string' ? observacao.trim() : undefined,
      evidencia,
    });
    broadcastTickets();
    void notifyWebhook({ event: 'chamado.criado', chamado: toStaffTicket(ticket) });
    return res.status(201).json({ message: 'Chamado registrado com sucesso!', chamado: toCitizenTicket(ticket) });
  } catch (error) {
    if (savedFilename) {
      try {
        await fs.promises.unlink(path.join(uploadDirectory, savedFilename));
      } catch (cleanupError) {
        console.error('Não foi possível remover um anexo após falha ao registrar o chamado:', cleanupError);
      }
    }
    console.error('Falha ao armazenar chamado ou anexo:', error);
    return res.status(500).json({ error: 'Não foi possível armazenar o chamado. Tente novamente.' });
  }
});

app.get('/api/chamados/acompanhar', (req, res) => {
  const id = typeof req.query.protocolo === 'string' ? req.query.protocolo.trim() : '';
  const cpf = typeof req.query.cpf === 'string'
    ? req.query.cpf.replace(/\D/g, '')
    : '';
  if (!id || !validarCPF(cpf)) {
    return res.status(400).json({ error: 'Informe um CPF válido e o número do protocolo.' });
  }

  const ticket = findCitizenTicket(id, hashLookupDocument(cpf));
  if (!ticket) {
    return res.status(404).json({ error: 'Não encontramos um chamado com esses dados.' });
  }
  return res.json({ chamado: toCitizenTicket(ticket) });
});

app.post('/api/auth/cidadao/login', (req, res) => {
  const cpf = typeof req.body.cpf === 'string' ? req.body.cpf : '';
  const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
  if (!validarCPF(cpf) || nome.length < 2) {
    return res.status(400).json({ error: 'Informe um nome e um CPF válido para continuar.' });
  }

  const normalizedCpf = cpf.replace(/\D/g, '');
  const token = randomUUID();
  citizenSessions.set(token, normalizedCpf);
  return res.json({ token, usuario: { nome, cpf: normalizedCpf } });
});

function getStaffSession(req: express.Request): AuthorizedEmployee | null {
  const token =
    req.header('Authorization')?.replace(/^Bearer\s+/i, '') ||
    (typeof req.query.token === 'string' ? req.query.token : '');
  return token ? staffSessions.get(token) ?? null : null;
}

function requireAuthorizedStaff(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!getStaffSession(req)) {
    return res.status(401).json({ error: 'Entre no painel da Prefeitura para consultar chamados.' });
  }
  return next();
}

app.get('/api/chamados', requireAuthorizedStaff, (req, res) => {
  const operator = getStaffSession(req);
  if (!operator) return res.status(401).json({ error: 'Entre no painel da Prefeitura para consultar chamados.' });
  const requestedSecretaria = parseSecretariaFilter(req.query.secretaria, res);
  if (requestedSecretaria === null) return;
  if (requestedSecretaria && requestedSecretaria !== operator.secretaria) {
    return res.status(403).json({ error: 'Você não tem acesso aos chamados desta secretaria.' });
  }
  return res.json({
    chamados: listTickets(operator.secretaria).map(toStaffTicket),
    counts: getTicketCounts(operator.secretaria),
  });
});

app.post('/api/chamados/:id/memorando', requireAuthorizedStaff, async (req, res) => {
  const operator = getStaffSession(req);
  if (!operator) return res.status(401).json({ error: 'Entre no painel da Prefeitura para gerar memorandos.' });
  const { id } = req.params;
  const { baseTecnica } = req.body;
  if (typeof id !== 'string' || typeof baseTecnica !== 'string' || !baseTecnica.trim() || baseTecnica.length > 4000) {
    return res.status(400).json({ error: 'Informe um parecer técnico de até 4.000 caracteres para gerar o memorando.' });
  }
  const ticket = getTicketById(id);
  if (!ticket) return res.status(404).json({ error: 'Chamado não encontrado.' });
  if (ticket.secretaria !== operator.secretaria) return res.status(404).json({ error: 'Chamado não encontrado.' });
  if (ticket.status === 'finalizado') return res.status(409).json({ error: 'Este chamado já foi finalizado.' });

  try {
    const memorandoInterno = await geraMemorandoTecnicoChamado([
      `Protocolo: ${ticket.id}`,
      `Problema: ${ticket.ocorrencia}`,
      `Endereço: ${ticket.rua}, ${ticket.bairro} (referência: ${ticket.referencia})`,
      `Número da luminária: ${ticket.numeroLuminaria || 'não informado'}`,
      `Placa do veículo: ${ticket.placa_veiculo || 'não informada'}`,
      `Linha do ônibus: ${ticket.linha_onibus || 'não informada'}`,
      `Praia / orla: ${ticket.praia_orla || 'não informada'}`,
      `Observações do cidadão: ${ticket.observacao || 'nenhuma'}`,
      `Base técnica fornecida pela equipe: ${baseTecnica.trim()}`,
    ].join('\n'));
    return res.json({ memorandoInterno });
  } catch (error) {
    console.error('Não foi possível gerar o memorando técnico:', error);
    return res.status(503).json({ error: 'Não foi possível gerar o memorando técnico. Tente novamente.' });
  }
});

app.patch('/api/chamados/:id/status', requireAuthorizedStaff, async (req, res) => {
  const { status, memorandoInterno, justificativa } = req.body;
  const { id } = req.params;
  const operator = getStaffSession(req);
  if (!operator) return res.status(401).json({ error: 'Entre no painel da Prefeitura para atualizar chamados.' });
  if (typeof id !== 'string' || !ticketStatuses.includes(status)) {
    return res.status(400).json({ error: 'Status de chamado inválido.' });
  }
  const existing = getTicketById(id);
  if (!existing) return res.status(404).json({ error: 'Chamado não encontrado.' });
  if (existing.secretaria !== operator.secretaria) return res.status(404).json({ error: 'Chamado não encontrado.' });
  if (existing.status === 'finalizado') {
    return res.status(409).json({ error: 'Chamados finalizados não podem ter o status alterado.' });
  }
  if (status === 'finalizado' && (typeof memorandoInterno !== 'string' || !memorandoInterno.trim())) {
    return res.status(400).json({ error: 'Gere o memorando técnico interno antes de finalizar o chamado.' });
  }
  if (status === 'finalizado' && (typeof justificativa !== 'string' || !justificativa.trim() || justificativa.length > 2000)) {
    return res.status(400).json({ error: 'Informe uma justificativa de encerramento de até 2.000 caracteres.' });
  }
  if (typeof memorandoInterno === 'string' && memorandoInterno.trim().length > 6000) {
    return res.status(400).json({ error: 'O memorando técnico deve ter no máximo 6.000 caracteres.' });
  }

  const resumoCidadao = status === 'finalizado'
    ? await traduzParecerParaCidadao(justificativa.trim())
    : undefined;
  const respostaCidadao = status === 'finalizado'
    ? `Atendimento concluído por ${operator.nomeProfissional} (Matrícula: ${operator.matricula}). Motivo técnico: ${justificativa.trim()}\n\nEm resumo: ${resumoCidadao}`
    : undefined;
  const ticket = updateTicketStatus(id, status, memorandoInterno, respostaCidadao, operator);
  if (!ticket) {
    return res.status(409).json({ error: 'Não foi possível atualizar o chamado.' });
  }

  broadcastTickets();
  const { memorandoInterno: _memorandoInterno, ...webhookTicket } = toStaffTicket(ticket);
  void notifyWebhook({ event: 'chamado.status_atualizado', chamado: webhookTicket });
  return res.json({ chamado: toStaffTicket(ticket) });
});

app.patch('/api/chamados/:id/notas', requireAuthorizedStaff, (req, res) => {
  const { notasInternas } = req.body;
  const { id } = req.params;
  const operator = getStaffSession(req);
  if (!operator) return res.status(401).json({ error: 'Entre no painel da Prefeitura para atualizar chamados.' });
  if (typeof id !== 'string' || typeof notasInternas !== 'string' || notasInternas.length > 2000) {
    return res.status(400).json({ error: 'As notas operacionais devem ter no máximo 2.000 caracteres.' });
  }
  const existing = getTicketById(id);
  if (!existing) return res.status(404).json({ error: 'Chamado não encontrado.' });
  if (existing.secretaria !== operator.secretaria) return res.status(404).json({ error: 'Chamado não encontrado.' });
  if (existing.status === 'finalizado') {
    return res.status(409).json({ error: 'As notas de um chamado finalizado são somente para leitura.' });
  }
  const ticket = updateTicketNotes(id, notasInternas.trim(), operator);
  if (!ticket) return res.status(409).json({ error: 'Não foi possível salvar as notas operacionais.' });
  broadcastTickets();
  return res.json({ chamado: toStaffTicket(ticket) });
});

app.get('/api/chamados/stream', requireAuthorizedStaff, (req, res) => {
  const operator = getStaffSession(req);
  if (!operator) return res.status(401).json({ error: 'Entre no painel da Prefeitura para consultar chamados.' });
  const requestedSecretaria = parseSecretariaFilter(req.query.secretaria, res);
  if (requestedSecretaria === null) return;
  if (requestedSecretaria && requestedSecretaria !== operator.secretaria) {
    return res.status(403).json({ error: 'Você não tem acesso aos chamados desta secretaria.' });
  }
  const secretaria = operator.secretaria;
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  ticketClients.set(res, secretaria);
  res.write(`data: ${JSON.stringify(buildTicketPayload(secretaria))}\n\n`);

  const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(heartbeat);
    ticketClients.delete(res);
  });
});

app.post('/api/auth/prefeitura/login', (req, res) => {
  const cpf = typeof req.body.cpf === 'string' ? req.body.cpf : '';
  const funcionario = findAuthorizedEmployee(cpf);
  if (!funcionario) {
    return res.status(403).json({ error: 'CPF sem autorização para acessar o painel da Prefeitura.' });
  }

  const token = randomUUID();
  staffSessions.set(token, funcionario);
  return res.json({
    autorizado: true,
    token,
    funcionario: {
      nome: funcionario.nomeProfissional,
      nomeProfissional: funcionario.nomeProfissional,
      cpf: funcionario.cpf,
      matricula: funcionario.matricula,
      cargo: funcionario.cargo,
      secretaria: funcionario.secretaria,
    },
  });
});

app.get('/api/telemetria/genai', requireAuthorizedStaff, (req, res) => {
  return res.json(getGeminiTelemetry());
});

app.post('/api/auth/cadastro', (req, res) => {
  const { nome, cpf, email, senha, role } = req.body;

  if (!nome || !cpf || !email || !senha || !role) {
    return res.status(400).json({ error: 'Todos os campos são obrigatórios.' });
  }

  const usuarios = lerUsuarios();
  const usuarioExiste = usuarios.find((u: any) => u.email === email || u.cpf === cpf);

  if (usuarioExiste) {
    return res.status(400).json({ error: 'E-mail ou CPF já cadastrados no sistema.' });
  }

  const novoUsuario = { nome, cpf, email, senha, role };
  usuarios.push(novoUsuario);
  salvarUsuarios(usuarios);

  return res.status(201).json({
    message: 'Usuário cadastrado com sucesso!',
    user: { nome, email, role },
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, senha, role } = req.body;

  if (!email || !senha || !role) {
    return res.status(400).json({ error: 'E-mail, senha e tipo de perfil são obrigatórios.' });
  }

  const usuarios = lerUsuarios();
  const usuario = usuarios.find(
    (u: any) => u.email === email && u.senha === senha && u.role === role,
  );

  if (!usuario) {
    return res.status(401).json({ error: 'Credenciais inválidas ou perfil incorreto.' });
  }

  return res.json({
    message: 'Login efetuado com sucesso!',
    user: { nome: usuario.nome, email: usuario.email, role: usuario.role },
  });
});

app.post('/api/assistente', async (req, res) => {
  try {
    const { pergunta } = req.body;

    if (!pergunta || typeof pergunta !== 'string' || !pergunta.trim()) {
      return res.status(400).json({ error: 'Pergunta inválida ou não informada.' });
    }

    const resposta = await respondeCidade(pergunta.trim());

    return res.status(200).json({ resposta });
  } catch (error) {
    console.error('Erro na rota /api/assistente:', error);

    const mensagem = error instanceof Error ? error.message : 'Não foi possível processar sua pergunta no momento.';
    const statusCode = /quota|rate limit|limit/i.test(mensagem) ? 503 : 500;

    return res.status(statusCode).json({ error: mensagem });
  }
});

app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? 'A imagem deve ter no máximo 5 MB.' : 'Não foi possível processar a imagem enviada.',
    });
  }
  if (error instanceof Error && error.message === 'Envie uma imagem JPG, PNG ou WEBP.') {
    return res.status(400).json({ error: error.message });
  }
  console.error('Erro não tratado na API:', error);
  return res.status(500).json({ error: 'O servidor encontrou um erro inesperado.' });
});

function inspectImage(buffer: Buffer): { mimeType: string; extension: string } | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  return null;
}

function loadLookupKey(): Buffer {
  fs.mkdirSync(path.dirname(lookupKeyPath), { recursive: true });
  try {
    return fs.readFileSync(lookupKeyPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const key = randomBytes(32);
    fs.writeFileSync(lookupKeyPath, key, { flag: 'wx', mode: 0o600 });
    return key;
  }
}

function hashLookupDocument(document: string): string {
  return createHmac('sha256', lookupKey).update(document).digest('hex');
}

function toCitizenTicket(ticket: NonNullable<ReturnType<typeof getTicketById>>) {
  const {
    documentoHash: _documentoHash,
    notasInternas: _notasInternas,
    memorandoInterno: _memorandoInterno,
    evidencia: _evidencia,
    ...safeTicket
  } = ticket;
  return safeTicket;
}

function toStaffTicket(ticket: NonNullable<ReturnType<typeof getTicketById>>) {
  const { documentoHash: _documentoHash, ...safeTicket } = ticket;
  return safeTicket;
}

function parseSecretariaFilter(value: unknown, res: express.Response): Secretaria | undefined | null {
  if (value === undefined) return undefined;
  if (!isSecretaria(value)) {
    res.status(400).json({ error: 'Secretaria inválida. Use iluminacao, mobilidade ou zeladoria.' });
    return null;
  }
  return value;
}

function isSecretaria(value: unknown): value is Secretaria {
  return typeof value === 'string' && secretarias.some((secretaria) => secretaria === value);
}

function buildTicketPayload(secretaria?: Secretaria) {
  return {
    chamados: listTickets(secretaria).map(toStaffTicket),
    counts: getTicketCounts(secretaria),
  };
}

function broadcastTickets() {
  for (const [client, secretaria] of ticketClients) {
    try {
      client.write(`data: ${JSON.stringify(buildTicketPayload(secretaria))}\n\n`);
    } catch (error) {
      console.error('Falha ao atualizar um cliente do stream de chamados:', error);
      ticketClients.delete(client);
    }
  }
}

async function notifyWebhook(payload: { event: string; chamado: unknown }) {
  const webhookUrl = process.env.CHAMADO_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      console.error(`Webhook de chamados respondeu com HTTP ${response.status}.`);
    }
  } catch (error) {
    console.error('Falha ao enviar webhook de chamado:', error);
  }
}

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
});
