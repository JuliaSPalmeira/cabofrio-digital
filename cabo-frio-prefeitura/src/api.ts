export const API_BASE = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:3001';

import type { Secretaria, TicketOccurrence } from '../../shared/secretarias';

export type TicketStatus = 'solicitacoes' | 'analise' | 'manutencao' | 'finalizado';
export type { Secretaria, TicketOccurrence } from '../../shared/secretarias';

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

export async function apiJson<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `Falha ao consultar o servidor (HTTP ${response.status}).`);
  return data;
}
