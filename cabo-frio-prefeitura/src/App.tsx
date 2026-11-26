import { Building2, LockKeyhole, LogOut, ShieldCheck, Lightbulb, TrafficCone, Trees } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { API_BASE } from './api';
import AccessibilityMenu, { type AccessibilitySettings } from './components/AccessibilityMenu';
import KanbanOperacional from './components/KanbanOperacional';
import type { Secretaria } from '../../shared/secretarias';

interface StaffSession {
  nome: string;
  cpf: string;
  matricula: string;
  cargo: string;
  secretaria: Secretaria;
  token: string;
}

const initialAccessibility: AccessibilitySettings = {
  highContrast: false,
  colorFilter: false,
  dyslexiaFont: false,
  largeCursor: false,
  textSpacing: false,
  fontSize: 16,
};

const secretariaNavigation = [
  { secretaria: 'iluminacao', label: 'Iluminação Pública', icon: Lightbulb },
  { secretaria: 'mobilidade', label: 'Mobilidade Urbana', icon: TrafficCone },
  { secretaria: 'zeladoria', label: 'Zeladoria e Praias', icon: Trees },
] as const;

export default function App() {
  const [staff, setStaff] = useState<StaffSession | null>(null);
  const [cpf, setCpf] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [accessibility, setAccessibility] = useState(initialAccessibility);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${accessibility.fontSize}px`;
    root.classList.toggle('high-contrast', accessibility.highContrast);
    root.classList.toggle('dyslexia-font', accessibility.dyslexiaFont);
    root.classList.toggle('large-cursor', accessibility.largeCursor);
  }, [accessibility]);

  const accessibilityStyle = {
    fontSize: `${accessibility.fontSize}px`,
    letterSpacing: accessibility.textSpacing ? '0.045em' : undefined,
    lineHeight: accessibility.textSpacing ? 1.85 : undefined,
    fontFamily: accessibility.dyslexiaFont ? '"Trebuchet MS", Arial, sans-serif' : undefined,
    filter: accessibility.colorFilter ? 'contrast(1.08) saturate(0.72) hue-rotate(15deg)' : undefined,
    ...(accessibility.highContrast ? { background: '#061324', color: '#f8fafc' } : {}),
  };

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/auth/prefeitura/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cpf }),
      });
      const result = (await response.json()) as {
        error?: string;
        token?: string;
        funcionario?: { nome: string; cpf: string; matricula: string; cargo: string; secretaria: Secretaria };
      };
      if (!response.ok || !result.token || !result.funcionario) {
        throw new Error(result.error || 'Não foi possível validar o acesso.');
      }
      setStaff({ ...result.funcionario, token: result.token });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Servidor indisponível. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  if (!staff) {
    return <div className="login-app" style={accessibilityStyle}><div className="login-accessibility"><AccessibilityMenu settings={accessibility} onChange={setAccessibility} /></div><main className="login-screen"><section className="login-card"><span className="login-symbol"><Building2 size={26} /></span><span className="eyebrow">ACESSO RESTRITO</span><h1>Portal da Prefeitura</h1><p>Área administrativa de operações da Comsercaf. A permissão é validada pelo servidor antes de liberar os chamados.</p><form onSubmit={(event) => void login(event)}><label htmlFor="staff-cpf">CPF ou ID funcional autorizado</label><input id="staff-cpf" inputMode="numeric" autoComplete="username" required value={cpf} onChange={(event) => setCpf(event.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="Digite o CPF" /><button className="admin-button primary" type="submit" disabled={loading}><LockKeyhole size={17} /> {loading ? 'Validando acesso...' : 'Entrar no painel'}</button>{error && <p className="error-banner" role="alert">{error}</p>}</form><div className="demo-access"><ShieldCheck size={16} /><div><strong>Acessos de demonstração por secretaria</strong><small>Iluminação: 52998224725</small><small>Mobilidade: 11144477735</small><small>Zeladoria: 93541134780</small></div></div><p className="login-note">Esta lista de autorização é simulada e mantida pelo servidor local.</p></section><footer>Ambiente administrativo · Cabo Frio Digital</footer></main></div>;
  }

  return (
    <div className="admin-shell" style={accessibilityStyle}>
      <aside className="sidebar">
        <div className="admin-brand">
          <span className="brand-monogram">CF</span>
          <span className="admin-brand-type"><strong>Cabo Frio</strong><small>digital</small><em>Prefeitura</em></span>
        </div>
        <div className="sidebar-group-label">OPERAÇÃO</div>
        {secretariaNavigation.filter((item) => item.secretaria === staff.secretaria).map(({ secretaria: option, label, icon: Icon }) => <div className="side-link active" key={option} aria-current="page"><Icon size={18} /> {label}</div>)}
        <div className="sidebar-bottom">
          <div className="staff-card">
            <span className="staff-avatar">{staff.nome.charAt(0)}</span>
            <span><strong>{staff.nome}</strong><small>{staff.cargo} · {staff.matricula}</small></span>
          </div>
          <button className="side-link logout-link" type="button" onClick={() => setStaff(null)}><LogOut size={17} /> Encerrar sessão</button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <div><span className="eyebrow">CABO FRIO · RJ</span><span className="topbar-title">Centro de Operações</span></div>
          <div className="admin-header-actions">
            <AccessibilityMenu settings={accessibility} onChange={setAccessibility} />
            <span className="signed-in"><span /> Sessão autenticada</span>
            <span className="user-name">{staff.nome}</span>
            <button className="icon-logout" type="button" onClick={() => setStaff(null)} aria-label="Encerrar sessão"><LogOut size={18} /></button>
          </div>
        </header>
        <div className="desktop-warning" role="status">O painel administrativo foi projetado para uso em computadores. Abra esta página em uma tela desktop para continuar.</div>
        <main className="admin-content"><KanbanOperacional token={staff.token} secretaria={staff.secretaria} /></main>
        <footer className="admin-footer">Dados simulados compartilhados · sincronização em tempo real</footer>
      </div>
    </div>
  );
}
