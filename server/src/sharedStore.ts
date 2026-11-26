import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { secretarias } from '../../shared/secretarias';
import type { Secretaria, TicketOccurrence } from '../../shared/secretarias';

export type TicketStatus = 'solicitacoes' | 'analise' | 'manutencao' | 'finalizado';
export type { TicketOccurrence } from '../../shared/secretarias';

export interface SharedTicket {
  id: string;
  secretaria: Secretaria;
  distrito: '1' | '2' | '3';
  bairro: string;
  rua: string;
  referencia: string;
  numeroLuminaria?: string;
  placa_veiculo?: string;
  linha_onibus?: string;
  praia_orla?: string;
  documentoHash?: string;
  documentoMascarado?: string;
  ocorrencia: TicketOccurrence;
  status: TicketStatus;
  dataCriacao: string;
  dataAtualizacao?: string;
  observacao?: string;
  notasInternas?: string;
  memorandoInterno?: string;
  respostaCidadao?: string;
  analistaResponsavel?: string;
  matriculaResponsavel?: string;
  evidencia?: {
    filename: string;
    mimeType: string;
    size: number;
    url: string;
  };
}

export interface AuthorizedEmployee {
  cpf: string;
  matricula: string;
  nomeProfissional: string;
  cargo: string;
  secretaria: Secretaria;
}

interface SharedDatabase {
  chamados: SharedTicket[];
  funcionarios_autorizados: AuthorizedEmployee[];
}

const databasePath = path.join(process.cwd(), 'data/shared-db.json');
const demoEmployees: AuthorizedEmployee[] = [
  { cpf: '52998224725', matricula: 'MAT-9982', nomeProfissional: 'Julia Souza', cargo: 'Operações Comsercaf', secretaria: 'iluminacao' },
  { cpf: '11144477735', matricula: 'MAT-9983', nomeProfissional: 'Rafael Oliveira', cargo: 'Mobilidade Urbana', secretaria: 'mobilidade' },
  { cpf: '93541134780', matricula: 'MAT-9984', nomeProfissional: 'Marina Costa', cargo: 'Zeladoria Urbana', secretaria: 'zeladoria' },
];

function readDatabase(): SharedDatabase {
  if (!fs.existsSync(databasePath)) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    const initialData: SharedDatabase = {
      chamados: [],
      funcionarios_autorizados: demoEmployees,
    };
    fs.writeFileSync(databasePath, JSON.stringify(initialData, null, 2));
    return initialData;
  }

  const parsed: unknown = JSON.parse(fs.readFileSync(databasePath, 'utf8'));
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !Array.isArray((parsed as SharedDatabase).chamados) ||
    !Array.isArray((parsed as SharedDatabase).funcionarios_autorizados)
  ) {
    throw new Error(`O banco compartilhado em ${databasePath} tem um formato inválido.`);
  }

  const loaded = parsed as SharedDatabase;
  const rawEmployees = loaded.funcionarios_autorizados as Array<Partial<AuthorizedEmployee> & { nome?: string }>;
  const employees: AuthorizedEmployee[] = [...demoEmployees];
  const seenCpfs = new Set(employees.map((employee) => employee.cpf));
  const seenMatriculas = new Set(employees.map((employee) => employee.matricula));
  rawEmployees.forEach((employee, index) => {
    const cpf = typeof employee.cpf === 'string' ? employee.cpf.replace(/\D/g, '') : '';
    if (!cpf || seenCpfs.has(cpf)) return;
    let matricula = typeof employee.matricula === 'string' && employee.matricula.trim()
      ? employee.matricula.trim()
      : `MAT-${new Date().getFullYear()}-CF${String(index + 1).padStart(2, '0')}`;
    if (seenMatriculas.has(matricula)) {
      let suffix = index + 1;
      do {
        matricula = `MAT-${new Date().getFullYear()}-CF${String(suffix++).padStart(2, '0')}`;
      } while (seenMatriculas.has(matricula));
    }

    employees.push({
      cpf,
      matricula,
      nomeProfissional: typeof employee.nomeProfissional === 'string' && employee.nomeProfissional.trim()
        ? employee.nomeProfissional.trim()
        : typeof employee.nome === 'string' && employee.nome.trim()
          ? employee.nome.trim()
          : 'Servidor autorizado',
      cargo: typeof employee.cargo === 'string' && employee.cargo.trim() ? employee.cargo.trim() : 'Operações Comsercaf',
        secretaria: secretarias.find((item) => item === employee.secretaria) ?? 'iluminacao',
    });
    seenCpfs.add(cpf);
    seenMatriculas.add(matricula);
  });
  const loadedTickets = loaded.chamados as Array<SharedTicket & { cpfSolicitante?: string }>;
  const hadLegacyCpf = loadedTickets.some((ticket) => 'cpfSolicitante' in ticket);
  const normalized: SharedDatabase = {
    ...loaded,
    funcionarios_autorizados: employees,
    chamados: loadedTickets.map(({ cpfSolicitante: _cpfSolicitante, ...ticket }) => ({
      ...ticket,
      secretaria: ticket.secretaria ?? 'iluminacao',
    })),
  };
  if (
    hadLegacyCpf ||
    loadedTickets.some((ticket) => !ticket.secretaria) ||
    JSON.stringify(rawEmployees) !== JSON.stringify(employees)
  ) writeDatabase(normalized);
  return normalized;
}

function writeDatabase(database: SharedDatabase): void {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  fs.writeFileSync(databasePath, JSON.stringify(database, null, 2));
}

let database = readDatabase();

export function listTickets(secretaria?: Secretaria): SharedTicket[] {
  return database.chamados
    .filter((ticket) => !secretaria || ticket.secretaria === secretaria)
    .sort(
    (first, second) => Date.parse(second.dataCriacao) - Date.parse(first.dataCriacao),
  );
}

export function createTicket(
  ticket: Omit<SharedTicket, 'id' | 'status' | 'dataCriacao'>,
): SharedTicket {
  const created: SharedTicket = {
    ...ticket,
    id: `CF-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
    status: 'solicitacoes',
    dataCriacao: new Date().toISOString(),
    dataAtualizacao: new Date().toISOString(),
  };
  const updatedDatabase = { ...database, chamados: [created, ...database.chamados] };
  writeDatabase(updatedDatabase);
  database = updatedDatabase;
  return created;
}

export function getTicketById(id: string): SharedTicket | null {
  return database.chamados.find((ticket) => ticket.id === id) ?? null;
}

export function findCitizenTicket(id: string, documentoHash: string): SharedTicket | null {
  const ticket = database.chamados.find((item) => item.id === id && item.documentoHash === documentoHash);
  return ticket ?? null;
}

export function findCitizenTickets(documentoHash: string): SharedTicket[] {
  return listTickets().filter((ticket) => ticket.documentoHash === documentoHash);
}

export function updateTicketStatus(
  id: string,
  status: TicketStatus,
  memorandoInterno?: string,
  respostaCidadao?: string,
  operator?: Pick<AuthorizedEmployee, 'nomeProfissional' | 'matricula'>,
): SharedTicket | null {
  const existing = database.chamados.find((ticket) => ticket.id === id);
  if (!existing || existing.status === 'finalizado') return null;
  if (status === 'finalizado' && (!memorandoInterno?.trim() || !respostaCidadao?.trim())) return null;

  const updated: SharedTicket = {
    ...existing,
    status,
    dataAtualizacao: new Date().toISOString(),
    ...(operator ? {
      analistaResponsavel: operator.nomeProfissional,
      matriculaResponsavel: operator.matricula,
    } : {}),
    ...(status === 'finalizado' ? { memorandoInterno: memorandoInterno?.trim() ?? '' } : {}),
    ...(status === 'finalizado' ? { respostaCidadao: respostaCidadao?.trim() ?? '' } : {}),
  };
  const updatedDatabase = {
    ...database,
    chamados: database.chamados.map((ticket) => (ticket.id === id ? updated : ticket)),
  };
  writeDatabase(updatedDatabase);
  database = updatedDatabase;
  return updated;
}

export function updateTicketNotes(
  id: string,
  notasInternas: string,
  operator: Pick<AuthorizedEmployee, 'nomeProfissional' | 'matricula'>,
): SharedTicket | null {
  const existing = database.chamados.find((ticket) => ticket.id === id);
  if (!existing || existing.status === 'finalizado') return null;

  const updated = {
    ...existing,
    notasInternas,
    dataAtualizacao: new Date().toISOString(),
    analistaResponsavel: operator.nomeProfissional,
    matriculaResponsavel: operator.matricula,
  };
  const updatedDatabase = {
    ...database,
    chamados: database.chamados.map((ticket) => (ticket.id === id ? updated : ticket)),
  };
  writeDatabase(updatedDatabase);
  database = updatedDatabase;
  return updated;
}

export function findAuthorizedEmployee(cpf: string): AuthorizedEmployee | null {
  const normalizedCpf = cpf.replace(/\D/g, '');
  return database.funcionarios_autorizados.find((employee) => employee.cpf === normalizedCpf) ?? null;
}

export function getTicketCounts(secretaria?: Secretaria) {
  const tickets = secretaria
    ? database.chamados.filter((ticket) => ticket.secretaria === secretaria)
    : database.chamados;
  return {
    total: tickets.length,
    solicitacoes: tickets.filter((ticket) => ticket.status === 'solicitacoes').length,
    analise: tickets.filter((ticket) => ticket.status === 'analise').length,
    manutencao: tickets.filter((ticket) => ticket.status === 'manutencao').length,
    finalizado: tickets.filter((ticket) => ticket.status === 'finalizado').length,
  };
}
