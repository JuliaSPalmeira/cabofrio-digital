import axios from 'axios';
import { AlertTriangle, Camera, CheckCircle2, ImagePlus, Lightbulb, Search, TrafficCone, Trees } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { API_BASE, type Secretaria, type SharedTicket, type TicketOccurrence } from '../api';
import { SECRETARIAS_CONFIG } from '../../../shared/secretarias';

interface Citizen {
  nome: string;
  cpf: string;
  token: string;
}

interface Props {
  secretaria: Secretaria;
  usuario: Citizen | null;
  onRequireAuth: () => void;
  onViewMyTickets: () => void;
}

const bairros: Record<'1' | '2' | '3', string[]> = {
  '1': ['Centro', 'Braga', 'Passagem', 'Jardim Esperança', 'Peró', 'Gamboa', 'São Cristóvão', 'Vila Nova', 'Foguete', 'Manoel Corrêa'],
  '2': ['Unamar', 'Aquarius', 'Samburá', 'Santo Antônio', 'Florestinha', 'Botafogo', 'Chavão', 'Nova Califórnia'],
  '3': [
    'Praia do Forte',
    'Praia das Dunas',
    'Praia do Peró',
    'Praia das Conchas',
    'Praia dos Foguetes',
    'Praia Brava',
    'Praia do Siqueira (Orla da Lagoa)',
    'Boulevard Canal / Passagem',
    'Praia de Unamar',
    'Praia de Barra de São João / Pontal',
  ],
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const luminariaExamples: Record<string, { distrito: '1' | '2'; bairro: string; rua: string }> = {
  '1234': { distrito: '1', bairro: 'Centro', rua: 'Rua Érico Coelho' },
  '281': { distrito: '1', bairro: 'Braga', rua: 'Avenida Teixeira e Souza' },
  '409': { distrito: '2', bairro: 'Unamar', rua: 'Estrada de São Jacinto' },
  '887': { distrito: '1', bairro: 'Passagem', rua: 'Rua Constantino Menelau' },
};

export default function FormularioReal({ secretaria, usuario, onRequireAuth, onViewMyTickets }: Props) {
  const service = SECRETARIAS_CONFIG[secretaria];
  const [distrito, setDistrito] = useState<'1' | '2' | '3'>('1');
  const [bairro, setBairro] = useState('');
  const [rua, setRua] = useState('');
  const [referencia, setReferencia] = useState('');
  const [numeroLuminaria, setNumeroLuminaria] = useState('');
  const [placaVeiculo, setPlacaVeiculo] = useState('');
  const [linhaOnibus, setLinhaOnibus] = useState('');
  const [luminariaMessage, setLuminariaMessage] = useState('');
  const [ocorrencia, setOcorrencia] = useState<TicketOccurrence | ''>('');
  const [observacao, setObservacao] = useState('');
  const [evidencia, setEvidencia] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<SharedTicket | null>(null);

  useEffect(() => {
    if (!evidencia) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(evidencia);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [evidencia]);

  const selecionarEvidencia = (file: File | null) => {
    setError('');
    if (!file) {
      setEvidencia(null);
      return;
    }
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setEvidencia(null);
      setError('Selecione uma imagem JPG, PNG ou WEBP.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setEvidencia(null);
      setError('A imagem deve ter no máximo 5 MB.');
      return;
    }
    setEvidencia(file);
  };

  const buscarLuminaria = () => {
    setError('');
    setLuminariaMessage('');
    const number = numeroLuminaria.trim().replace(/^0+/, '');
    const location = luminariaExamples[number];
    if (!number || !location) {
      setLuminariaMessage(number
        ? 'Não localizamos esse número na base demonstrativa. Você pode preencher o endereço manualmente.'
        : 'Digite o número da luminária para iniciar a busca.');
      return;
    }

    setDistrito(location.distrito);
    setBairro(location.bairro);
    setRua(location.rua);
    setReferencia(`Luminária ${number}`);
    setLuminariaMessage(`Luminária ${number} localizada. Endereço preenchido: ${location.rua}, ${location.bairro}.`);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!ocorrencia) {
      setError('Selecione o tipo de ocorrência antes de continuar.');
      return;
    }
    if (!service.occurrences.some((item) => item.value === ocorrencia)) {
      setError('Selecione um tipo de ocorrência válido para esta secretaria.');
      return;
    }
    if (!usuario) {
      onRequireAuth();
      return;
    }

    const formData = new FormData();
    formData.append('distrito', distrito);
    formData.append('secretaria', secretaria);
    formData.append('bairro', bairro);
    formData.append('rua', rua);
    formData.append('referencia', referencia);
    if (secretaria === 'iluminacao') formData.append('numeroLuminaria', numeroLuminaria.trim());
    if (placaVeiculo.trim()) formData.append('placa_veiculo', placaVeiculo.trim());
    if (linhaOnibus.trim()) formData.append('linha_onibus', linhaOnibus.trim());
    if (distrito === '3' && bairro) formData.append('praia_orla', bairro);
    formData.append('ocorrencia', ocorrencia);
    formData.append('observacao', observacao);
    if (evidencia) formData.append('arquivo', evidencia, evidencia.name);

    setEnviando(true);
    try {
      const response = await axios.post<{ chamado: SharedTicket }>(`${API_BASE}/api/chamados`, formData, {
        headers: { Authorization: `Bearer ${usuario.token}` },
      });
      setCreated(response.data.chamado);
    } catch (reason) {
      if (axios.isAxiosError<{ error?: string }>(reason)) {
        setError(reason.response?.data?.error || 'Não foi possível registrar o chamado.');
      } else {
        setError(reason instanceof Error ? reason.message : 'Não foi possível registrar o chamado.');
      }
    } finally {
      setEnviando(false);
    }
  };

  const limparFormulario = () => {
    setCreated(null);
    setDistrito('1');
    setBairro('');
    setRua('');
    setReferencia('');
    setNumeroLuminaria('');
    setPlacaVeiculo('');
    setLinhaOnibus('');
    setLuminariaMessage('');
    setOcorrencia('');
    setObservacao('');
    setEvidencia(null);
    setError('');
  };

  if (created) {
    return <section className="form-card success-card" role="status"><CheckCircle2 size={40} /><span className="eyebrow">Protocolo registrado</span><h2>Obrigado por ajudar Cabo Frio.</h2><p>Seu protocolo <strong>#{created.id}</strong> foi enviado à equipe técnica.</p><button className="button button-primary" type="button" onClick={onViewMyTickets}>Ver meus chamados</button><button className="button button-outline" type="button" onClick={limparFormulario}>Registrar outro chamado</button></section>;
  }

  return (
    <section className="form-card">
      <span className="eyebrow">{service.label}</span>
      <h2>Solicitar serviço</h2>
      <p>Preencha os detalhes do local. A autenticação será solicitada somente quando você enviar o chamado.</p>
      {!usuario && <div className="notice"><AlertTriangle size={17} /> Você pode preparar o chamado sem entrar. O envio exige confirmação de identidade.</div>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <form className="service-form" onSubmit={(event) => void submit(event)}>
        {secretaria === 'iluminacao' && <section className="luminaire-search" aria-labelledby="luminaire-search-title">
          <strong id="luminaire-search-title">Você sabe o número da luminária?</strong>
          <p>Ela é uma placa de identificação no braço ou no poste.</p>
          <label className="form-field">
            <span>Número da Luminária (Opcional)</span>
            <span className="luminaire-number-input">
              <input value={numeroLuminaria} maxLength={50} onChange={(event) => setNumeroLuminaria(event.target.value)} placeholder="Ex.: 1234" />
              <button type="button" className="luminaire-search-button" onClick={buscarLuminaria}><Search size={16} /> Buscar luminária</button>
            </span>
          </label>
          {luminariaMessage && <p className="luminaire-result" role="status">{luminariaMessage}</p>}
          <p className="luminaire-hint">Se não souber o número da luminária, preencha o endereço do poste.</p>
        </section>}
        <div className="form-field"><span>Região</span><div className="choice-row"><button type="button" className={distrito === '1' ? 'choice selected' : 'choice'} onClick={() => { setDistrito('1'); setBairro(''); }}>Cabo Frio (Sede)</button><button type="button" className={distrito === '2' ? 'choice selected' : 'choice'} onClick={() => { setDistrito('2'); setBairro(''); }}>Tamoios (2º distrito)</button>{secretaria === 'zeladoria' && <button type="button" className={distrito === '3' ? 'choice selected' : 'choice'} onClick={() => { setDistrito('3'); setBairro(''); }}>Orla / Praias</button>}</div></div>
        <div className="form-grid">
          <label className="form-field"><span>{distrito === '3' ? 'Praia / Orla *' : 'Bairro *'}</span><select required value={bairro} onChange={(event) => setBairro(event.target.value)}><option value="">Selecione</option>{bairros[distrito].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="form-field"><span>Rua e número próximo *</span><input required value={rua} onChange={(event) => setRua(event.target.value)} placeholder="Ex.: Rua Araruama, próximo ao nº 40" /></label>
        </div>
        <label className="form-field"><span>Ponto de referência *</span><input required value={referencia} onChange={(event) => setReferencia(event.target.value)} placeholder="Ex.: próximo à escola municipal" /></label>
        <label className="form-field"><span>CPF do Solicitante</span><input value={usuario?.cpf || ''} readOnly placeholder="Entre na sua conta para preencher o CPF" aria-describedby="citizen-cpf-help" /></label>
        <p id="citizen-cpf-help" className="form-footnote">{usuario ? 'CPF vinculado à sua sessão autenticada e usado para acompanhar o protocolo.' : 'O CPF será preenchido automaticamente após entrar.'}</p>
        <fieldset className="occurrence-fieldset">
          <legend>Tipo de ocorrência *</legend>
          <div className="occurrence-grid">
            {service.occurrences.map(({ value, label }) => {
              const Icon = secretaria === 'iluminacao' ? Lightbulb : secretaria === 'mobilidade' ? TrafficCone : Trees;
              return (
              <button
                type="button"
                key={value}
                aria-pressed={ocorrencia === value}
                className={`occurrence-option${ocorrencia === value ? ' selected' : ''}`}
                onClick={() => setOcorrencia(value)}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{label}</span>
              </button>
              );
            })}
          </div>
        </fieldset>
        {secretaria === 'mobilidade' && ['veiculo_abandonado', 'vaga_especial_irregular', 'transporte_irregular'].includes(ocorrencia) && <label className="form-field"><span>Placa do Veículo (opcional)</span><input value={placaVeiculo} maxLength={20} onChange={(event) => setPlacaVeiculo(event.target.value.toUpperCase())} placeholder="Ex.: ABC1D23" /></label>}
        {secretaria === 'mobilidade' && ocorrencia === 'transporte_irregular' && <label className="form-field"><span>Linha do Ônibus (opcional)</span><input value={linhaOnibus} maxLength={50} onChange={(event) => setLinhaOnibus(event.target.value)} placeholder="Ex.: 301 - Jardim Esperança" /></label>}
        <div className="form-field evidence-field">
          <span>Anexar Evidência Visual (Opcional)</span>
          <label className="evidence-dropzone">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Selecionar uma foto de evidência"
              onChange={(event) => selecionarEvidencia(event.target.files?.[0] ?? null)}
            />
            <span className="evidence-icon"><Camera size={22} /></span>
            <strong>Adicione uma foto do local com problema para agilizar a triagem.</strong>
            <span className="evidence-hint">JPG, PNG ou WEBP · até 5 MB</span>
          </label>
          {previewUrl && evidencia && <figure className="evidence-preview"><img src={previewUrl} alt="Pré-visualização da foto selecionada" /><figcaption><ImagePlus size={15} /> {evidencia.name}</figcaption><button type="button" onClick={() => selecionarEvidencia(null)} aria-label="Remover a foto selecionada">Remover</button></figure>}
        </div>
        <label className="form-field"><span>Observação (opcional)</span><textarea rows={3} value={observacao} onChange={(event) => setObservacao(event.target.value)} placeholder="Inclua um detalhe que ajude a equipe a localizar o problema." /></label>
        <button className="button button-primary" type="submit" disabled={enviando}>{enviando ? 'Enviando...' : usuario ? 'Enviar solicitação' : 'Entrar e enviar solicitação'}</button>
      </form>
      <p className="form-footnote">* Campos obrigatórios</p>
    </section>
  );
}
