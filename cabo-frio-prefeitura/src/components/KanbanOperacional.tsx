import { Activity, Clock3, MapPin, Pencil, RefreshCw, Save, StickyNote, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { API_BASE, apiJson, type Secretaria, type SharedTicket, type TicketStatus } from '../api';
import { getOccurrenceLabel, SECRETARIAS_CONFIG } from '../../../shared/secretarias';

interface Props {
  token: string;
  secretaria: Secretaria;
}

const columns: Array<{ status: TicketStatus; title: string; tone: string }> = [
  { status: 'solicitacoes', title: 'Solicitações', tone: 'requests' },
  { status: 'analise', title: 'Em Análise', tone: 'analysis' },
  { status: 'manutencao', title: 'Em Manutenção', tone: 'maintenance' },
  { status: 'finalizado', title: 'Finalizados', tone: 'done' },
];

interface TicketPayload {
  chamados: SharedTicket[];
  counts: { total: number; solicitacoes: number; analise: number; manutencao: number; finalizado: number };
}

const emptyPayload: TicketPayload = { chamados: [], counts: { total: 0, solicitacoes: 0, analise: 0, manutencao: 0, finalizado: 0 } };

interface FinalizeRequest {
  ticket: SharedTicket;
  technicalBasis: string;
  memorandum: string;
}

export default function KanbanOperacional({ token, secretaria }: Props) {
  const [payload, setPayload] = useState(emptyPayload);
  const [error, setError] = useState('');
  const [busyTicket, setBusyTicket] = useState('');
  const [editingNotes, setEditingNotes] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [finalizeRequest, setFinalizeRequest] = useState<FinalizeRequest | null>(null);
  const [generatingMemo, setGeneratingMemo] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const result = await apiJson<TicketPayload>(`/api/chamados?secretaria=${secretaria}`, token);
        if (active) {
          setPayload(result);
          setError('');
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar chamados.');
      }
    };

    void refresh();
    const eventSource = new EventSource(`${API_BASE}/api/chamados/stream?token=${encodeURIComponent(token)}&secretaria=${secretaria}`);
    eventSource.onmessage = (event) => {
      try {
        const update = JSON.parse(event.data) as TicketPayload;
        if (active) {
          setPayload(update);
          setError('');
        }
      } catch (reason) {
        console.error('Não foi possível interpretar a atualização de chamados:', reason);
      }
    };
    eventSource.onerror = () => {
      if (active) setError('Conexão em tempo real indisponível. Tentando sincronizar novamente.');
    };
    const interval = window.setInterval(() => void refresh(), 10000);
    return () => {
      active = false;
      eventSource.close();
      window.clearInterval(interval);
    };
  }, [token, secretaria]);

  const grouped = useMemo(
    () => Object.fromEntries(columns.map((column) => [column.status, payload.chamados.filter((ticket) => ticket.status === column.status)])) as Record<TicketStatus, SharedTicket[]>,
    [payload.chamados],
  );

  const replaceTicket = (updated: SharedTicket) => {
    setPayload((current) => {
      const tickets = current.chamados.map((ticket) => ticket.id === updated.id ? updated : ticket);
      return {
        chamados: tickets,
        counts: {
          total: tickets.length,
          solicitacoes: tickets.filter((ticket) => ticket.status === 'solicitacoes').length,
          analise: tickets.filter((ticket) => ticket.status === 'analise').length,
          manutencao: tickets.filter((ticket) => ticket.status === 'manutencao').length,
          finalizado: tickets.filter((ticket) => ticket.status === 'finalizado').length,
        },
      };
    });
  };

  const updateStatus = async (id: string, status: TicketStatus, memorandoInterno?: string, justificativa?: string) => {
    setBusyTicket(id);
    setError('');
    try {
      const result = await apiJson<{ chamado: SharedTicket }>(`/api/chamados/${encodeURIComponent(id)}/status`, token, {
        method: 'PATCH',
        body: JSON.stringify({ status, memorandoInterno, justificativa }),
      });
      replaceTicket(result.chamado);
      setFinalizeRequest(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar o protocolo.');
    } finally {
      setBusyTicket('');
    }
  };

  const requestStatus = (ticket: SharedTicket, status: TicketStatus) => {
    if (status === 'finalizado') {
      setFinalizeRequest({ ticket, technicalBasis: ticket.notasInternas || '', memorandum: '' });
      return;
    }
    void updateStatus(ticket.id, status);
  };

  const generateMemo = async () => {
    if (!finalizeRequest?.technicalBasis.trim()) return;
    setGeneratingMemo(true);
    setError('');
    try {
      const result = await apiJson<{ memorandoInterno: string }>(
        `/api/chamados/${encodeURIComponent(finalizeRequest.ticket.id)}/memorando`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ baseTecnica: finalizeRequest.technicalBasis.trim() }),
        },
      );
      setFinalizeRequest((current) => current ? { ...current, memorandum: result.memorandoInterno } : current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível gerar o memorando técnico.');
    } finally {
      setGeneratingMemo(false);
    }
  };

  const saveNotes = async (ticket: SharedTicket) => {
    setBusyTicket(ticket.id);
    setError('');
    try {
      const result = await apiJson<{ chamado: SharedTicket }>(`/api/chamados/${encodeURIComponent(ticket.id)}/notas`, token, {
        method: 'PATCH',
        body: JSON.stringify({ notasInternas: noteDraft }),
      });
      replaceTicket(result.chamado);
      setEditingNotes('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar as notas operacionais.');
    } finally {
      setBusyTicket('');
    }
  };

  return (
    <section className="operations-panel">
      <div className="panel-title-row">
        <div><span className="eyebrow">OPERAÇÃO · {SECRETARIAS_CONFIG[secretaria].label.toUpperCase()}</span><h2>Chamados de {SECRETARIAS_CONFIG[secretaria].label}</h2><p>Atualizações compartilhadas em tempo real com o Portal do Cidadão.</p></div>
        <span className="live-indicator"><span /> AO VIVO</span>
      </div>
      {error && <p className="error-banner" role="alert">{error}</p>}
      <div className="operations-summary">
        <div><span>Total de protocolos</span><strong>{payload.counts.total}</strong></div>
        <div><span>Solicitações</span><strong>{payload.counts.solicitacoes}</strong></div>
        <div><span>Em análise</span><strong>{payload.counts.analise}</strong></div>
        <div><span>Em manutenção</span><strong>{payload.counts.manutencao}</strong></div>
        <div><span>Finalizados</span><strong>{payload.counts.finalizado}</strong></div>
      </div>
      <div className="kanban-columns">
        {columns.map((column) => (
          <section className={`kanban-column ${column.tone}`} key={column.status} aria-label={column.title}>
            <header><h3>{column.title}</h3><span>{grouped[column.status].length}</span></header>
            {grouped[column.status].length === 0
              ? <p className="empty-column">Nenhum protocolo nesta etapa.</p>
              : grouped[column.status].map((ticket) => {
                const finalized = ticket.status === 'finalizado';
                return (
                  <article className="ticket-card" key={ticket.id}>
                    <div className="ticket-card-top"><strong>#{ticket.id}</strong><time dateTime={ticket.dataCriacao}><Clock3 size={13} /> {new Date(ticket.dataCriacao).toLocaleDateString('pt-BR')}</time></div>
                    <h4>{getOccurrenceLabel(ticket.ocorrencia)}</h4>
                    <p><MapPin size={14} /> {ticket.bairro} · {ticket.rua}</p>
                    <p className="ticket-reference">{ticket.referencia}</p>
                    {ticket.numeroLuminaria && <p className="ticket-reference">Luminária nº {ticket.numeroLuminaria}</p>}
                    {ticket.placa_veiculo && <p className="ticket-reference">Placa do veículo: {ticket.placa_veiculo}</p>}
                    {ticket.linha_onibus && <p className="ticket-reference">Linha do ônibus: {ticket.linha_onibus}</p>}
                    {ticket.praia_orla && <p className="ticket-reference">Praia / Orla: {ticket.praia_orla}</p>}
                    {ticket.observacao && <p className="ticket-observation">{ticket.observacao}</p>}
                    {ticket.evidencia && <a className="ticket-evidence" href={`${API_BASE}${ticket.evidencia.url}?token=${encodeURIComponent(token)}`} target="_blank" rel="noreferrer"><img src={`${API_BASE}${ticket.evidencia.url}?token=${encodeURIComponent(token)}`} alt={`Evidência visual do protocolo ${ticket.id}`} loading="lazy" /><span>Ver evidência visual</span></a>}

                    <section className="operational-notes" aria-label="Notas operacionais da equipe">
                      <h5><StickyNote size={15} /> Notas Operacionais da Equipe</h5>
                      {finalized
                        ? <p className="notes-readonly">{ticket.notasInternas || 'Nenhuma nota registrada.'}</p>
                        : editingNotes === ticket.id
                          ? <div className="notes-editor"><textarea aria-label={`Notas operacionais do protocolo ${ticket.id}`} maxLength={2000} value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} /><div><button type="button" onClick={() => setEditingNotes('')}><X size={14} /> Cancelar</button><button type="button" disabled={busyTicket === ticket.id} onClick={() => void saveNotes(ticket)}><Save size={14} /> Salvar nota</button></div></div>
                          : <><p className={ticket.notasInternas ? 'notes-readonly' : 'notes-empty'}>{ticket.notasInternas || 'Nenhuma anotação adicionada.'}</p><button className="notes-edit-button" type="button" onClick={() => { setNoteDraft(ticket.notasInternas || ''); setEditingNotes(ticket.id); }}><Pencil size={14} /> {ticket.notasInternas ? 'Editar' : 'Adicionar nota'}</button></>}
                    </section>

                    {ticket.memorandoInterno && <section className="internal-memorandum" aria-label="Memorando interno da equipe"><h5>Memorando técnico interno · uso exclusivo da Prefeitura</h5><pre>{ticket.memorandoInterno}</pre></section>}
                    {ticket.respostaCidadao && <p className="staff-citizen-response"><strong>Resposta enviada ao cidadão</strong>{ticket.respostaCidadao}</p>}
                    <label className="status-select-label">Atualizar status<select value={ticket.status} disabled={finalized || busyTicket === ticket.id} onChange={(event) => requestStatus(ticket, event.target.value as TicketStatus)} aria-label={`Atualizar status de ${ticket.id}`}>{columns.map((option) => <option value={option.status} key={option.status}>{option.title}</option>)}</select></label>
                    {ticket.analistaResponsavel && ticket.matriculaResponsavel && <p className="ticket-operator">👤 Operador: {ticket.analistaResponsavel} ({ticket.matriculaResponsavel})</p>}
                  </article>
                );
              })}
          </section>
        ))}
      </div>
      <p className="sync-note"><RefreshCw size={14} /> Sincronização imediata via eventos e verificação periódica de contingência <Activity size={14} /></p>

      {finalizeRequest && (
        <div className="finalize-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyTicket) setFinalizeRequest(null); }}>
          <section className="finalize-modal" role="dialog" aria-modal="true" aria-labelledby="finalize-title">
            <h2 id="finalize-title">⚠️ Tem certeza que deseja finalizar esta solicitação?</h2>
            <p><strong>{finalizeRequest.ticket.id}</strong><br />{finalizeRequest.ticket.rua}, {finalizeRequest.ticket.bairro}</p>
            <label htmlFor="technical-basis">Justificativa técnica do atendimento (usada no memorando e enviada ao cidadão) *</label>
            <textarea id="technical-basis" required maxLength={4000} rows={4} value={finalizeRequest.technicalBasis} onChange={(event) => setFinalizeRequest({ ...finalizeRequest, technicalBasis: event.target.value, memorandum: '' })} />
            <button className="generate-memo-button" type="button" disabled={!finalizeRequest.technicalBasis.trim() || generatingMemo || Boolean(busyTicket)} onClick={() => void generateMemo()}>{generatingMemo ? 'Gerando memorando...' : 'Gerar memorando interno com IA'}</button>
            {finalizeRequest.memorandum && <section className="memorandum-preview" aria-label="Prévia interna do memorando"><h3>Memorando/Ofício Oficial · somente equipe</h3><pre>{finalizeRequest.memorandum}</pre><p>A resposta ao cidadão incluirá a justificativa e a identificação funcional da equipe responsável.</p></section>}
            <div className="finalize-actions">
              <button type="button" disabled={Boolean(busyTicket) || generatingMemo} onClick={() => setFinalizeRequest(null)}>Cancelar</button>
              <button type="button" disabled={!finalizeRequest.memorandum.trim() || !finalizeRequest.technicalBasis.trim() || Boolean(busyTicket) || generatingMemo} onClick={() => void updateStatus(finalizeRequest.ticket.id, 'finalizado', finalizeRequest.memorandum.trim(), finalizeRequest.technicalBasis.trim())}>{busyTicket ? 'Traduzindo e salvando...' : 'Confirmar Encerramento'}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
