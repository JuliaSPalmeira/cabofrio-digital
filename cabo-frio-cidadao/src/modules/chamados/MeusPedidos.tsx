import { AlertCircle, Bot, CalendarDays, CheckCircle2, Clock3, Landmark, Lightbulb, LockKeyhole, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { API_BASE, type SharedTicket, type TicketStatus } from '../../api';
import { getOccurrenceLabel, SECRETARIAS_CONFIG } from '../../../../shared/secretarias';

interface CitizenSession {
  cpf: string;
  token: string;
}

interface Props {
  citizen: CitizenSession | null;
  onRequireAuth: () => void;
}

const statusLabels: Record<TicketStatus, string> = {
  solicitacoes: 'Solicitações',
  analise: 'Em Análise',
  manutencao: 'Em Manutenção',
  finalizado: 'Finalizados',
};

const statusOrder: TicketStatus[] = ['solicitacoes', 'analise', 'manutencao', 'finalizado'];

export default function MeusPedidos({ citizen, onRequireAuth }: Props) {
  const [chamados, setChamados] = useState<SharedTicket[]>([]);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!citizen) {
      setChamados([]);
      setErro('');
      setCarregando(false);
      return;
    }

    let active = true;

    const refresh = async (initial: boolean) => {
      if (initial) setCarregando(true);
      try {
        const response = await fetch(`${API_BASE}/api/chamados/meus`, {
          headers: { Authorization: `Bearer ${citizen.token}` },
        });
        const result = await response.json() as { chamados?: SharedTicket[]; error?: string };
        if (!response.ok) throw new Error(result.error || 'Não foi possível consultar os protocolos.');
        if (active) {
          setChamados(result.chamados ?? []);
          setErro('');
        }
      } catch (reason) {
        if (active) setErro(reason instanceof Error ? reason.message : 'Não foi possível consultar os protocolos.');
      } finally {
        if (active && initial) setCarregando(false);
      }
    };

    void refresh(true);
    const interval = window.setInterval(() => void refresh(false), 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [citizen?.token]);

  if (!citizen) {
    return (
      <section className="tracking-page tracking-logged-out">
        <div className="tracking-locked-card">
          <span className="tracking-locked-icon"><LockKeyhole size={25} aria-hidden="true" /></span>
          <h2>Consulte seus chamados</h2>
          <p>Entre com seu CPF para acompanhar o andamento das suas solicitações.</p>
          <button className="button button-primary" type="button" onClick={onRequireAuth}>Entrar</button>
        </div>
      </section>
    );
  }

  return (
    <section className="tracking-page">
      <header className="tracking-heading">
        <span className="eyebrow">SERVIÇOS MUNICIPAIS</span>
        <h2>Meus chamados</h2>
        <p>Seus chamados são carregados automaticamente e atualizados em tempo real.</p>
      </header>

      <section className="tracking-results" aria-live="polite">
        {erro && <p className="tracking-error" role="alert"><AlertCircle size={17} /> {erro}</p>}
        {carregando && chamados.length === 0 && <div className="tracking-empty"><Clock3 size={27} /><strong>Consultando seus chamados</strong><span>Buscando atualizações dos protocolos.</span></div>}
        {!carregando && chamados.length === 0 && !erro && <div className="tracking-empty"><Clock3 size={27} /><strong>Nenhum chamado registrado</strong><span>Quando você enviar uma solicitação, ela aparecerá aqui.</span></div>}
        {chamados.map((chamado) => {
          const currentStep = statusOrder.indexOf(chamado.status);
          return (
            <article className="tracking-card" key={chamado.id}>
              <div className="tracking-card-heading">
                <span className={`tracking-status ${chamado.status}`}><span /> {statusLabels[chamado.status]}</span>
                <strong>Protocolo {chamado.id}</strong>
              </div>
              <span className={`secretaria-tag secretaria-${chamado.secretaria}`}>{SECRETARIAS_CONFIG[chamado.secretaria].label}</span>
              <ol className="tracking-progress" aria-label={`Etapas do chamado: ${statusLabels[chamado.status]}`}>
                {statusOrder.map((step, index) => <li className={index === currentStep ? 'current' : index < currentStep ? 'complete' : ''} key={step} aria-current={index === currentStep ? 'step' : undefined}><span>{index < currentStep ? <CheckCircle2 size={14} /> : index + 1}</span><small>{statusLabels[step]}</small></li>)}
              </ol>
              <div className="tracking-detail"><MapPin size={18} /><div><span>Localização</span><strong>{chamado.rua}, {chamado.bairro}</strong><small>{chamado.referencia}</small></div></div>
              <div className="tracking-detail"><Lightbulb size={18} /><div><span>Problema encontrado</span><strong>{getOccurrenceLabel(chamado.ocorrencia)}</strong>{chamado.numeroLuminaria && <small>Luminária nº {chamado.numeroLuminaria}</small>}{chamado.placa_veiculo && <small>Placa do veículo: {chamado.placa_veiculo}</small>}{chamado.linha_onibus && <small>Linha do ônibus: {chamado.linha_onibus}</small>}{chamado.praia_orla && <small>Praia / Orla: {chamado.praia_orla}</small>}</div></div>
              <div className="tracking-detail"><CalendarDays size={18} /><div><span>Dados pessoais</span><strong>CPF {chamado.documentoMascarado || '••••'}</strong></div></div>
              <div className="tracking-timeline"><CheckCircle2 size={17} /><span>Status atualizado em {new Date(chamado.dataAtualizacao || chamado.dataCriacao).toLocaleDateString('pt-BR')}</span></div>
              {chamado.respostaCidadao && <div className="citizen-response" role="status"><Bot size={19} aria-hidden="true" /><div><strong>Mensagem da Prefeitura para você</strong><p>{chamado.respostaCidadao}</p></div></div>}
            </article>
          );
        })}
      </section>

      <footer className="tracking-seal"><span><Landmark size={26} /></span><strong>Prefeitura Municipal de Cabo Frio</strong><small>Serviços públicos para todos</small></footer>
    </section>
  );
}
