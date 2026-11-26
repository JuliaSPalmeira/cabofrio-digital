import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { ArrowLeft, ArrowRight, Bot, ClipboardList, Lightbulb, MapPin, ShieldCheck, Sparkles, TrafficCone, Trees, Waves } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import AccessibilityMenu, { type AccessibilitySettings } from './components/AccessibilityMenu';
import { API_BASE, apiJson } from './api';
import type { Secretaria } from '../../shared/secretarias';
import ChatIA from './modules/ChatIA';
import FormularioReal from './modules/FormularioReal';
import MeusPedidos from './modules/chamados/MeusPedidos';

interface Citizen {
  nome: string;
  cpf: string;
  token: string;
}

type Screen = 'inicio' | 'servicos' | 'formulario' | 'assistente' | 'meus_chamados';

const initialAccessibility: AccessibilitySettings = {
  highContrast: false,
  colorFilter: false,
  dyslexiaFont: false,
  largeCursor: false,
  textSpacing: false,
  fontSize: 16,
};

const serviceApps = [
  { secretaria: 'iluminacao' as const, title: 'Iluminação Pública', subtitle: 'Solicitar reparo', icon: Lightbulb, tone: 'gold' },
  { secretaria: 'mobilidade' as const, title: 'Mobilidade e Trânsito', subtitle: 'Sinalização e transporte', icon: TrafficCone, tone: 'blue' },
  { secretaria: 'zeladoria' as const, title: 'Zeladoria, Obras e Praias', subtitle: 'Cuidar dos espaços públicos', icon: Trees, tone: 'green' },
];

const miniApps = [
  { title: 'Assistente virtual', subtitle: 'Pergunte à Conchirha', icon: Bot, screen: 'assistente' as const, tone: 'blue' },
];

function GoogleSignInButton({ onGoogleUser }: { onGoogleUser: (name: string) => void }) {
  const [message, setMessage] = useState('');
  const signIn = useGoogleLogin({
    onSuccess: async ({ access_token }) => {
      try {
        const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${access_token}` },
        });
        if (!response.ok) throw new Error('Não foi possível consultar o perfil Google.');
        const profile = (await response.json()) as { name?: string };
        onGoogleUser(profile.name || '');
        setMessage('Conta Google confirmada. Informe o CPF para concluir a autenticação simulada.');
      } catch (reason) {
        setMessage(reason instanceof Error ? reason.message : 'Falha ao confirmar a conta Google.');
      }
    },
    onError: () => setMessage('Não foi possível autenticar com o Google. Tente novamente.'),
  });

  return <div className="google-login"><button className="button button-outline" type="button" onClick={() => signIn()}>G&nbsp; Continuar com Google</button>{message && <p role="status">{message}</p>}</div>;
}

function CitizenShell() {
  const [currentView, setCurrentView] = useState<'home' | 'module'>('home');
  const [telaAtual, setTelaAtual] = useState<Screen>('inicio');
  const [selectedSecretaria, setSelectedSecretaria] = useState<Secretaria>('iluminacao');
  const screen: Screen = currentView === 'home' ? 'inicio' : telaAtual;
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authName, setAuthName] = useState('');
  const [authCpf, setAuthCpf] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [settings, setSettings] = useState(initialAccessibility);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${settings.fontSize}px`;
    root.classList.toggle('high-contrast', settings.highContrast);
    root.classList.toggle('dyslexia-font', settings.dyslexiaFont);
    root.classList.toggle('large-cursor', settings.largeCursor);
  }, [settings]);

  const openAuth = () => {
    setAuthError('');
    setAuthOpen(true);
  };

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await apiJson<{ token: string; usuario: { nome: string; cpf: string } }>('/api/auth/cidadao/login', {
        method: 'POST',
        body: JSON.stringify({ nome: authName, cpf: authCpf }),
      });
      setCitizen({ ...result.usuario, token: result.token });
      setAuthOpen(false);
    } catch (reason) {
      setAuthError(reason instanceof Error ? reason.message : 'Não foi possível validar seus dados.');
    } finally {
      setAuthLoading(false);
    }
  };

  const navigate = (nextScreen: Screen) => {
    setTelaAtual(nextScreen);
    setCurrentView(nextScreen === 'inicio' ? 'home' : 'module');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const goBack = () => navigate('inicio');
  const openForm = (secretaria: Secretaria = 'iluminacao') => {
    setSelectedSecretaria(secretaria);
    navigate('formulario');
  };

  return (
    <div
      className="app-shell"
      style={{
        fontSize: `${settings.fontSize}px`,
        letterSpacing: settings.textSpacing ? '0.045em' : undefined,
        lineHeight: settings.textSpacing ? 1.85 : undefined,
        fontFamily: settings.dyslexiaFont ? '"Trebuchet MS", Arial, sans-serif' : undefined,
        filter: settings.colorFilter ? 'contrast(1.08) saturate(0.72) hue-rotate(15deg)' : undefined,
        ...(settings.highContrast ? { background: '#061324', color: '#f8fafc' } : {}),
      }}
    >
      <header className="topbar">
        <button className="brand" type="button" onClick={() => { setCurrentView('home'); setTelaAtual('inicio'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Cabo Frio Digital, início"><span className="brand-mark">CF</span><span><strong>Cabo Frio</strong><small>digital</small></span></button>
        <nav className="top-actions" aria-label="Acesso rápido"><button className="tracking-nav-button" type="button" onClick={() => navigate('meus_chamados')}><ClipboardList size={16} /> Meus chamados</button><AccessibilityMenu settings={settings} onChange={setSettings} />{citizen ? <button className="account-chip" type="button" onClick={() => setCitizen(null)}><ShieldCheck size={16} /> {citizen.nome.split(' ')[0]} · Sair</button> : <button className="button button-outline sign-in-button" type="button" onClick={openAuth}>Entrar</button>}</nav>
      </header>

      <main className="main-content">
        {screen !== 'inicio' && <button className="back-link" type="button" onClick={goBack}><ArrowLeft size={17} /> Início</button>}
        {screen === 'inicio' && <>
          <section className="welcome-hero">
            <div className="welcome-copy"><span className="eyebrow">PORTAL DE SERVIÇOS MUNICIPAIS</span><h1>Tudo de Cabo Frio,<br /><span>em um só lugar.</span></h1><p>Serviços públicos e atendimento municipal em um só lugar.</p><button className="button button-light" type="button" onClick={() => openForm()}>Solicitar serviço <ArrowRight size={17} /></button></div>
            <div className="hero-art" aria-hidden="true"><div className="sun-disc" /><Waves className="hero-wave wave-one" /><Waves className="hero-wave wave-two" /><span className="hero-pin pin-one"><MapPin size={20} /></span><span className="hero-pin pin-two"><Sparkles size={18} /></span></div>
          </section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">SERVIÇOS MUNICIPAIS</span><h2>O que você precisa hoje?</h2></div><button className="text-button" type="button" onClick={() => navigate('servicos')}>Ver serviços <ArrowRight size={16} /></button></div><div className="mini-app-grid">{serviceApps.map(({ secretaria, title, subtitle, icon: Icon, tone }) => <button className="mini-app" type="button" key={secretaria} onClick={() => openForm(secretaria)}><span className={`mini-app-icon ${tone}`}><Icon size={23} /></span><span className="mini-app-copy"><strong>{title}</strong><small>{subtitle}</small></span><ArrowRight className="mini-app-arrow" size={17} /></button>)}{miniApps.map(({ title, subtitle, icon: Icon, screen: destination, tone }) => <button className="mini-app" type="button" key={title} onClick={() => navigate(destination)}><span className={`mini-app-icon ${tone}`}><Icon size={23} /></span><span className="mini-app-copy"><strong>{title}</strong><small>{subtitle}</small></span><ArrowRight className="mini-app-arrow" size={17} /></button>)}</div></section>
        </>}
        {screen === 'servicos' && <section className="dashboard-page"><div className="section-heading"><div><span className="eyebrow">CATÁLOGO DE SERVIÇOS</span><h2>Serviços da cidade</h2><p>Escolha um serviço para continuar. O envio de chamados pede autenticação apenas no final.</p></div></div><div className="mini-app-grid">{serviceApps.map(({ secretaria, title, subtitle, icon: Icon, tone }) => <button className="mini-app" type="button" key={secretaria} onClick={() => openForm(secretaria)}><span className={`mini-app-icon ${tone}`}><Icon size={23} /></span><span className="mini-app-copy"><strong>{title}</strong><small>{subtitle}</small></span><ArrowRight className="mini-app-arrow" size={17} /></button>)}{miniApps.map(({ title, subtitle, icon: Icon, screen: destination, tone }) => <button className="mini-app" type="button" key={title} onClick={() => navigate(destination)}><span className={`mini-app-icon ${tone}`}><Icon size={23} /></span><span className="mini-app-copy"><strong>{title}</strong><small>{subtitle}</small></span><ArrowRight className="mini-app-arrow" size={17} /></button>)}</div></section>}
        {screen === 'servicos' && <section className="dashboard-page"><div className="section-heading"><div><span className="eyebrow">CATÁLOGO DE SERVIÇOS</span><h2>Serviços da cidade</h2><p>Escolha um serviço para continuar. O envio de chamados pede autenticação apenas no final.</p></div></div><div className="mini-app-grid">{serviceApps.map(({ secretaria, title, subtitle, icon: Icon, tone }) => <button className="mini-app" type="button" key={secretaria} onClick={() => openForm(secretaria)}><span className={`mini-app-icon ${tone}`}><Icon size={23} /></span><span className="mini-app-copy"><strong>{title}</strong><small>{subtitle}</small></span><ArrowRight className="mini-app-arrow" size={17} /></button>)}{miniApps.map(({ title, subtitle, icon: Icon, screen: destination, tone }) => <button className="mini-app" type="button" key={title} onClick={() => navigate(destination)}><span className={`mini-app-icon ${tone}`}><Icon size={23} /></span><span className="mini-app-copy"><strong>{title}</strong><small>{subtitle}</small></span><ArrowRight className="mini-app-arrow" size={17} /></button>)}</div></section>}
        {screen === 'formulario' && <FormularioReal key={selectedSecretaria} secretaria={selectedSecretaria} usuario={citizen} onRequireAuth={openAuth} onViewMyTickets={() => navigate('meus_chamados')} />}
        {screen === 'meus_chamados' && <MeusPedidos citizen={citizen} onRequireAuth={openAuth} />}
        {screen === 'assistente' && <ChatIA />}
      </main>

      <footer className="site-footer"><span>© Cabo Frio Digital · Serviços municipais ao alcance de todos</span></footer>

      {authOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="modal-close" type="button" onClick={() => setAuthOpen(false)} aria-label="Fechar">×</button><span className="modal-icon"><ShieldCheck size={24} /></span><span className="eyebrow">IDENTIFICAÇÃO SEGURA</span><h2 id="auth-title">Entre para enviar seu chamado</h2><p>Você pode usar os serviços públicos e consultar notícias sem entrar. A identificação só é exigida para registrar uma solicitação.</p><form className="service-form" onSubmit={(event) => void submitAuth(event)}><label className="form-field"><span>Nome completo</span><input required minLength={2} value={authName} onChange={(event) => setAuthName(event.target.value)} autoComplete="name" placeholder="Como podemos chamar você?" /></label><label className="form-field"><span>CPF</span><input required inputMode="numeric" minLength={11} maxLength={14} value={authCpf} onChange={(event) => setAuthCpf(event.target.value.replace(/\D/g, '').slice(0, 11))} autoComplete="off" placeholder="Somente números" /></label>{authError && <p className="inline-error" role="alert">{authError}</p>}<button className="button button-primary" type="submit" disabled={authLoading}>{authLoading ? 'Validando...' : 'Continuar com CPF (simulação Gov.br)'}</button></form>{googleClientId && <GoogleSignInButton onGoogleUser={(name) => { setAuthName(name); setAuthError('Agora informe seu CPF para concluir a identificação simulada.'); }} />}</section></div>}
    </div>
  );
}

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';

export default function App() {
  return googleClientId ? <GoogleOAuthProvider clientId={googleClientId}><CitizenShell /></GoogleOAuthProvider> : <CitizenShell />;
}
