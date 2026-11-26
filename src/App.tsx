import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { 
  Lightbulb, AlertTriangle, CheckCircle2,
  X, Accessibility, Sparkles, ArrowLeft, Bot
} from 'lucide-react';
import ChatIA from './ChatIA';

type Distrito = '1' | '2'; 
type TipoOcorrencia = 'apagada' | 'piscando' | 'acesa_dia' | 'cabo_partido' | 'praca' | 'led_defeito';
type StatusProtocolo =
  | 'triagem'
  | 'campo'
  | 'concluido'
  | 'analise'
  | 'manutencao'
  | 'finalizado';
type TipoAcesso = 'cidadao' | 'empresa';

const getStatusPedido = (status: StatusProtocolo) => {
  switch (status) {
    case 'analise':
      return { label: 'Em Análise', classes: 'bg-blue-100 text-blue-800 border border-blue-200' };
    case 'manutencao':
      return { label: 'Em Manutenção', classes: 'bg-amber-100 text-amber-800 border border-amber-200' };
    case 'finalizado':
      return { label: 'Finalizado', classes: 'bg-emerald-100 text-emerald-800 border border-emerald-200' };
    case 'triagem':
      return { label: 'Em Análise', classes: 'bg-blue-100 text-blue-800 border border-blue-200' };
    case 'campo':
      return { label: 'Em Manutenção', classes: 'bg-amber-100 text-amber-800 border border-amber-200' };
    case 'concluido':
      return { label: 'Finalizado', classes: 'bg-emerald-100 text-emerald-800 border border-emerald-200' };
    default:
      return { label: 'Em Análise', classes: 'bg-blue-100 text-blue-800 border border-blue-200' };
  }
};

interface Usuario {
  nome: string;
  cpf: string;
  whatsapp: string;
  email: string;
  distritoPadrao: Distrito;
  avatar: string;
  tipo?: 'cidadao' | 'empresa';
  senha?: string;
}

interface Denuncia {
  id: string;
  distrito: Distrito;
  bairro: string;
  rua: string;
  referencia: string;
  numeroPoste?: string;
  ocorrencia: TipoOcorrencia;
  status: StatusProtocolo;
  dataCriacao: string;
  cpfSolicitante: string;
  observacao?: string;
}

const STORAGE_KEYS = {
  usuarios: 'cabofrio_usuarios_v1',
  denuncias: 'cabofrio_denuncias_v1',
  usuarioAtual: 'cabofrio_usuario_atual_v1'
} as const;

const buttonHoverClass = 'transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_12px_24px_rgba(14,116,144,0.18)] active:translate-y-0';
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';

function GoogleLoginBridge({
  onLoginReady,
  onSuccess,
  onError,
}: {
  onLoginReady: React.Dispatch<React.SetStateAction<(() => void) | null>>;
  onSuccess: (tokenResponse: { access_token?: string }) => void;
  onError: () => void;
}) {
  const googleLogin = useGoogleLogin({ onSuccess, onError });

  useEffect(() => {
    onLoginReady(() => googleLogin);
    return () => onLoginReady(null);
  }, [googleLogin, onLoginReady]);

  return null;
}

// [MODIFICAÇÃO: validação real de CPF, incluindo dígitos verificadores]
const validarNomeCompleto = (valor: string) => /^[A-Za-zÀ-ÿ\s]{8,}$/.test(valor.trim());
const validarCpf = (valor: string) => {
  const cpf = valor.replace(/\D/g, '');
  if (cpf.length !== 11 || /^([0-9])\1{10}$/.test(cpf)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i += 1) {
    soma += Number(cpf.charAt(i)) * (10 - i);
  }

  let primeiroDigito = 11 - (soma % 11);
  if (primeiroDigito >= 10) primeiroDigito = 0;

  if (Number(cpf.charAt(9)) !== primeiroDigito) return false;

  soma = 0;
  for (let i = 0; i < 10; i += 1) {
    soma += Number(cpf.charAt(i)) * (11 - i);
  }

  let segundoDigito = 11 - (soma % 11);
  if (segundoDigito >= 10) segundoDigito = 0;

  return Number(cpf.charAt(10)) === segundoDigito;
};
const formatarCpf = (valor: string) => valor.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\.\d{3})(\d)/, '$1.$2').replace(/(\.\d{3}\.\d{3})(\d)/, '$1-$2');
const mensagemSenhaInvalida = 'A senha deve conter no mínimo 6 caracteres, incluindo pelo menos 1 número e 1 caractere especial (como @, $, !, %, *, ?, &).';
const validarSenha = (valor: string) => /^(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/.test(valor);
const validarMatricula = (valor: string) => /^[A-Za-z0-9]{4,10}$/.test(valor.trim());
const validarPoste = (valor: string) => /^[A-Za-z0-9]{1,8}$/.test(valor.trim());

const AVATARES_PADRAO = [
  { id: 'sem_foto', label: 'Sem Foto', url: '👤' },
  { id: 'tartaruga', label: 'Tartaruga Marinha', url: '🐢' },
  { id: 'mico', label: 'Mico-Leão-Dourado', url: '🐒' },
  { id: 'gaivota', label: 'Gaivota das Dunas', url: '🕊️' },
  { id: 'orquidea', label: 'Orquídea da Restinga', url: '🌸' },
];

const BAIRROS_POR_DISTRITO: Record<Distrito, string[]> = {
  '1': ['Centro', 'Braga', 'Passagem', 'Jardim Esperança', 'Peró', 'Gamboa', 'São Cristóvão', 'Vila Nova', 'Foguete', 'Manoel Corrêa'],
  '2': ['Unamar', 'Aquarius', 'Samburá', 'Santo Antônio', 'Florestinha', 'Botafogo', 'Chavão', 'Nova Califórnia']
};

const OCORRENCIAS_CONFIG = {
  apagada: { label: 'Lâmpada Apagada à Noite', icon: Lightbulb, classe: 'border-blue-200' },
  piscando: { label: 'Lâmpada Piscando', icon: Lightbulb, classe: 'border-amber-200' },
  acesa_dia: { label: 'Lâmpada Acesa Durante o Dia', icon: Lightbulb, classe: 'border-yellow-200' },
  cabo_partido: { label: 'Cabo/Fio Partido ou Caído na Via', icon: AlertTriangle, classe: 'border-red-400 bg-red-50/30' },
  praca: { label: 'Manutenção em Praça Pública', icon: Sparkles, classe: 'border-emerald-200' },
  led_defeito: { label: 'Luminária de LED Apagada', icon: Lightbulb, classe: 'border-purple-200' }
};

interface AccessibilityMenuProps {
  isDarkMode: boolean;
  setIsDarkMode: (value: boolean) => void;
  daltonismMode: boolean;
  setDaltonismMode: (value: boolean) => void;
  setFontSize: React.Dispatch<React.SetStateAction<number>>;
  textSpacing: boolean;
  setTextSpacing: (value: boolean) => void;
  dyslexiaFont: boolean;
  setDyslexiaFont: (value: boolean) => void;
  largeCursor: boolean;
  setLargeCursor: (value: boolean) => void;
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
}

const AccessibilityMenu: React.FC<AccessibilityMenuProps> = ({
  isDarkMode,
  setIsDarkMode,
  daltonismMode,
  setDaltonismMode,
  setFontSize,
  textSpacing,
  setTextSpacing,
  dyslexiaFont,
  setDyslexiaFont,
  largeCursor,
  setLargeCursor,
  isOpen,
  setIsOpen,
}) => {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Abrir menu de acessibilidade universal"
        aria-expanded={isOpen}
        aria-controls="acessibilidade-menu"
        className={`flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition-all ${
          isDarkMode
            ? 'border-blue-700 bg-blue-900 text-white hover:bg-blue-800'
            : 'border-blue-200 bg-slate-50 text-blue-900 hover:bg-blue-50'
        } shadow-sm`}
      >
        <Accessibility size={16} />
        <span className="hidden sm:inline">Acessibilidade</span>
      </button>

      {isOpen && (
        <div
          id="acessibilidade-menu"
          role="menu"
          aria-label="Menu de acessibilidade"
          className={`absolute right-0 top-12 z-[100] w-72 rounded-2xl border p-3 shadow-2xl backdrop-blur-sm ${
            isDarkMode
              ? 'border-slate-700 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-blue-100 p-1.5 text-blue-700">
                <Accessibility size={14} />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">
                Acessibilidade
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Fechar menu de acessibilidade"
              className="text-slate-400 hover:text-slate-600"
            >
              <X size={15} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsDarkMode(!isDarkMode)}
              aria-label={isDarkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className={`rounded-xl border px-2 py-2 text-[11px] font-black transition-all ${
                isDarkMode
                  ? 'border-amber-500 bg-amber-400 text-slate-950'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
            </button>

            <button
              type="button"
              onClick={() => setDaltonismMode(!daltonismMode)}
              aria-label={daltonismMode ? 'Desativar filtro para daltonismo' : 'Ativar filtro para daltonismo'}
              className={`rounded-xl border px-2 py-2 text-[11px] font-black transition-all ${
                daltonismMode
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {daltonismMode ? 'Daltonismo On' : 'Daltonismo Off'}
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setFontSize(14)}
              aria-label="Diminuir tamanho do texto"
              className={`rounded-xl border px-2 py-2 text-xs font-black transition-all ${
                isDarkMode
                  ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => setFontSize(16)}
              aria-label="Retornar ao tamanho padrão do texto"
              className={`rounded-xl border px-2 py-2 text-[11px] font-black transition-all ${
                isDarkMode
                  ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              padrão
            </button>
            <button
              type="button"
              onClick={() => setFontSize(21)}
              aria-label="Aumentar tamanho do texto"
              className={`rounded-xl border px-2 py-2 text-xs font-black transition-all ${
                isDarkMode
                  ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              A+
            </button>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => setTextSpacing(!textSpacing)}
              aria-pressed={textSpacing}
              aria-label={textSpacing ? 'Desativar espaçamento de texto' : 'Ativar espaçamento de texto'}
              className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition-all ${
                textSpacing
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Espaçamento</span>
              <span>{textSpacing ? 'Ativo' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDyslexiaFont(!dyslexiaFont)}
              aria-pressed={dyslexiaFont}
              aria-label={dyslexiaFont ? 'Desativar fonte amigável para dislexia' : 'Ativar fonte amigável para dislexia'}
              className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition-all ${
                dyslexiaFont
                  ? 'border-violet-600 bg-violet-50 text-violet-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Dislexia</span>
              <span>{dyslexiaFont ? 'Ativo' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLargeCursor(!largeCursor)}
              aria-pressed={largeCursor}
              aria-label={largeCursor ? 'Desativar cursor gigante' : 'Ativar cursor gigante'}
              className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition-all ${
                largeCursor
                  ? 'border-amber-600 bg-amber-50 text-amber-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Cursor gigante</span>
              <span>{largeCursor ? 'Ativo' : 'Off'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  type CurrentView = 'home' | 'meus-pedidos';

  const [telaAtual, setTelaAtual] = useState<'home_publica' | 'nova_denuncia' | 'empresa' | 'assistente'>('home_publica');
  const [currentView, setCurrentView] = useState<CurrentView>('home');
  const [usuarioLogado, setUsuarioLogado] = useState<Usuario | null>(null);
  const [usuariosCadastrados, setUsuariosCadastrados] = useState<Usuario[]>([]);
  const [denuncias, setDenuncias] = useState<Denuncia[]>([]);

  const [modalAuthAberto, setModalAuthAberto] = useState(false);
  const [abaAuth, setAbaAuth] = useState<'login' | 'cadastro'>('login');
  const [tipoAcessoLogin, setTipoAcessoLogin] = useState<TipoAcesso>('cidadao');
  const [tipoAcessoCadastro, setTipoAcessoCadastro] = useState<TipoAcesso>('cidadao');
  const [lembrarMe, setLembrarMe] = useState(false);
  const [formMatricula, setFormMatricula] = useState('');
  const [msgErroLogin, setMsgErroLogin] = useState('');
  const [msgErroCadastro, setMsgErroCadastro] = useState('');

  const [altoContraste, setAltoContraste] = useState(false);
  const [modoDaltonismo, setModoDaltonismo] = useState(false);
  const [tamanhoFonte, setTamanhoFonte] = useState(16);
  const [espacamentoTexto, setEspacamentoTexto] = useState(false);
  const [fonteDislexia, setFonteDislexia] = useState(false);
  const [cursorGigante, setCursorGigante] = useState(false);
  const [showAccessibilityMenu, setShowAccessibilityMenu] = useState(false);
  const [statusFiltro, setStatusFiltro] = useState<'todos' | StatusProtocolo>('todos');
  const [buscaPedido, setBuscaPedido] = useState('');

  const [formNome, setFormNome] = useState('');
  const [formCpf, setFormCpf] = useState('');
  const [formWhatsApp, setFormWhatsApp] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formSenha, setFormSenha] = useState('');
  const [formDistrito, setFormDistrito] = useState<Distrito>('1');
  const [avatarSelecionado, setAvatarSelecionado] = useState('sem_foto');
  const [errosCadastro, setErrosCadastro] = useState<Record<string, string>>({});

  const [loginCpf, setLoginCpf] = useState('');
  const [loginSenha, setLoginSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [modalNovaSolicitacaoAberto, setModalNovaSolicitacaoAberto] = useState(false);
  const [googleLogin, setGoogleLogin] = useState<(() => void) | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${tamanhoFonte}px`;
  }, [tamanhoFonte]);

  useEffect(() => {
    const savedUsers = localStorage.getItem(STORAGE_KEYS.usuarios);
    const savedRequests = localStorage.getItem(STORAGE_KEYS.denuncias);
    const savedCurrentUser = localStorage.getItem(STORAGE_KEYS.usuarioAtual);

    if (savedUsers) {
      setUsuariosCadastrados(JSON.parse(savedUsers));
    }

    if (savedRequests) {
      setDenuncias(JSON.parse(savedRequests));
    }

    if (savedCurrentUser) {
      setUsuarioLogado(JSON.parse(savedCurrentUser));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.usuarios, JSON.stringify(usuariosCadastrados));
  }, [usuariosCadastrados]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.denuncias, JSON.stringify(denuncias));
  }, [denuncias]);

  useEffect(() => {
    if (usuarioLogado) {
      localStorage.setItem(STORAGE_KEYS.usuarioAtual, JSON.stringify(usuarioLogado));
    } else {
      localStorage.removeItem(STORAGE_KEYS.usuarioAtual);
    }
  }, [usuarioLogado]);

  useEffect(() => {
    if (!modalAuthAberto) {
      resetFormularioCadastro();
      setMsgErroLogin('');
      setMsgErroCadastro('');
    }
  }, [modalAuthAberto]);

  const limparErroLogin = () => {
    setMsgErroLogin('');
  };

  const limparErroCadastroCampo = (campo: string) => {
    setErrosCadastro((prev) => {
      if (!prev[campo]) return prev;
      const proximo = { ...prev };
      delete proximo[campo];
      return Object.keys(proximo).length > 0 ? proximo : {};
    });
    setMsgErroCadastro('');
  };

  const limparErrosAutenticacao = () => {
    setMsgErroLogin('');
    setMsgErroCadastro('');
    setErrosCadastro({});
  };

  const handleCpfChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 11);
    setFormCpf(formatarCpf(digits));
    limparErroCadastroCampo('cpf');
  };

  const handleWhatsAppChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 11);
    const masked = digits
      .replace(/^(\d{2})(\d)/g, '($1) $2')
      .replace(/(\d{5})(\d)/, '$1-$2')
      .substring(0, 15);

    setFormWhatsApp(masked);
    limparErroCadastroCampo('whatsapp');
  };

  // [MODIFICAÇÃO: limpeza total do estado de cadastro para evitar dados persistidos na tela]
  const resetFormularioCadastro = () => {
    setFormNome('');
    setFormCpf('');
    setFormWhatsApp('');
    setFormEmail('');
    setFormSenha('');
    setFormMatricula('');
    setFormDistrito('1');
    setAvatarSelecionado('sem_foto');
    setTipoAcessoCadastro('cidadao');
    setErrosCadastro({});
    setMsgErroCadastro('');
  };

  const handleGoogleLoginSuccess = async (tokenResponse: { access_token?: string }) => {
    const accessToken = tokenResponse?.access_token;

    if (!accessToken) {
      setMsgErroLogin('Não foi possível autenticar com o Google. Tente novamente.');
      return;
    }

    try {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error('Falha ao buscar perfil do Google.');
      }

      const googleUser = await response.json();
      const usuarioGoogle: Usuario = {
        nome: googleUser.name || 'Usuário Google',
        cpf: '',
        whatsapp: '',
        email: googleUser.email || '',
        distritoPadrao: '1',
        avatar: 'sem_foto',
        tipo: 'cidadao',
        senha: 'google-auth',
      };

      const userPayload = { ...usuarioGoogle, role: 'cidadao' };
      localStorage.setItem('user', JSON.stringify(userPayload));
      localStorage.setItem(STORAGE_KEYS.usuarioAtual, JSON.stringify(usuarioGoogle));
      setUsuarioLogado(usuarioGoogle);
      setModalAuthAberto(false);
      setAbaAuth('login');
      setTelaAtual('home_publica');
      setMsgErroLogin('');
      setMsgErroCadastro('');
    } catch (error) {
      setMsgErroLogin('Não foi possível recuperar os dados do seu perfil do Google.');
    }
  };

  const iniciarLoginGoogle = () => {
    if (googleLogin) {
      googleLogin();
      return;
    }

    const mensagem = 'Login com Google indisponível. Configure VITE_GOOGLE_CLIENT_ID para ativá-lo.';
    if (abaAuth === 'login') {
      setMsgErroLogin(mensagem);
    } else {
      setMsgErroCadastro(mensagem);
    }
  };

  const handleCadastro = (e: React.FormEvent) => {
    e.preventDefault();
    setMsgErroCadastro('');
    const proximoErro: Record<string, string> = {};

    if (tipoAcessoCadastro === 'cidadao') {
      if (!formNome.trim()) {
        proximoErro.nome = 'Por favor, informe seu nome completo.';
      } else if (!validarNomeCompleto(formNome)) {
        proximoErro.nome = 'Nome completo inválido. Use ao menos 8 caracteres com letras e espaços.';
      }

      const cpfLimpo = formCpf.replace(/\D/g, '');
      if (!cpfLimpo) {
        proximoErro.cpf = 'CPF é obrigatório.';
      } else if (!validarCpf(cpfLimpo)) {
        proximoErro.cpf = 'Por favor, insira um CPF válido.';
      }

      if (!formWhatsApp.trim()) {
        proximoErro.whatsapp = 'WhatsApp é obrigatório.';
      }

      if (!formEmail.trim()) {
        proximoErro.email = 'E-mail é obrigatório.';
      }

      if (!formSenha) {
        proximoErro.senha = 'Senha é obrigatória.';
      } else if (!validarSenha(formSenha)) {
        proximoErro.senha = mensagemSenhaInvalida;
      }

      setErrosCadastro(proximoErro);
      if (Object.keys(proximoErro).length > 0) {
        setMsgErroCadastro('Corrija os campos destacados antes de continuar.');
        return;
      }

      const novo: Usuario = {
        nome: formNome.trim(),
        cpf: cpfLimpo,
        whatsapp: formWhatsApp.replace(/\D/g, '').slice(0, 11),
        email: formEmail.trim(),
        distritoPadrao: formDistrito,
        avatar: avatarSelecionado,
        tipo: 'cidadao',
        senha: formSenha
      };

      const jaExiste = usuariosCadastrados.some((usuario) => usuario.email.toLowerCase() === novo.email.toLowerCase() && usuario.tipo === 'cidadao');
      if (jaExiste) {
        setMsgErroCadastro('Este e-mail já está cadastrado como cidadão.');
        return;
      }

      setUsuariosCadastrados((prev) => [...prev, novo]);
      setUsuarioLogado(novo);
      resetFormularioCadastro();
      setModalAuthAberto(false);
      setTelaAtual('home_publica');
    } else {
      if (!formNome.trim()) {
        proximoErro.nome = 'Informe o nome do funcionário.';
      } else if (!validarNomeCompleto(formNome)) {
        proximoErro.nome = 'Nome do funcionário inválido.';
      }

      if (!formMatricula.trim()) {
        proximoErro.matricula = 'Matrícula funcional é obrigatória.';
      } else if (!validarMatricula(formMatricula)) {
        proximoErro.matricula = 'Matrícula inválida. Use letras e números, de 4 a 10 caracteres.';
      }

      if (!formEmail.trim()) {
        proximoErro.email = 'E-mail é obrigatório.';
      }

      if (!formSenha) {
        proximoErro.senha = 'Senha é obrigatória.';
      } else if (!validarSenha(formSenha)) {
        proximoErro.senha = mensagemSenhaInvalida;
      }

      setErrosCadastro(proximoErro);
      if (Object.keys(proximoErro).length > 0) {
        setMsgErroCadastro('Corrija os campos destacados antes de continuar.');
        return;
      }

      const funcionario: Usuario = {
        nome: formNome.trim(),
        cpf: formMatricula.trim(),
        whatsapp: '00000000000',
        email: formEmail.trim(),
        distritoPadrao: '1',
        avatar: 'orquidea',
        tipo: 'empresa',
        senha: formSenha
      };

      const jaExiste = usuariosCadastrados.some((usuario) => usuario.email.toLowerCase() === funcionario.email.toLowerCase() && usuario.tipo === 'empresa');
      if (jaExiste) {
        setMsgErroCadastro('Este e-mail já está cadastrado como funcionário.');
        return;
      }

      setUsuariosCadastrados((prev) => [...prev, funcionario]);
      setUsuarioLogado(funcionario);
      resetFormularioCadastro();
      setModalAuthAberto(false);
      setTelaAtual('empresa');
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setMsgErroLogin('');

    if (!loginCpf || !loginSenha) {
      setMsgErroLogin('Por favor, digite suas credenciais de acesso.');
      return;
    }

    const cpfLimpo = loginCpf.replace(/\D/g, '');
    const usuarioEncontrado = usuariosCadastrados.find((usuario) => {
      const ehEmpresa = tipoAcessoLogin === 'empresa';
      const mesmoTipo = (usuario.tipo ?? 'cidadao') === (ehEmpresa ? 'empresa' : 'cidadao');
      const mesmaChave = usuario.cpf === cpfLimpo || usuario.email.toLowerCase() === loginCpf.toLowerCase();
      return mesmoTipo && mesmaChave && usuario.senha === loginSenha && usuario.email.toLowerCase() !== '';
    });

    if (tipoAcessoLogin === 'empresa') {
      if (usuarioEncontrado && usuarioEncontrado.tipo === 'empresa' && usuarioEncontrado.cpf === cpfLimpo) {
        setUsuarioLogado(usuarioEncontrado);
        setModalAuthAberto(false);
        setTelaAtual('empresa');
        return;
      }

      if (loginCpf === '123' && loginSenha === '123') {
        const usuarioDemo: Usuario = {
          nome: 'julia funcionaria',
          cpf: loginCpf,
          whatsapp: '22999999999',
          email: 'julia@comsercaf.gov.br',
          distritoPadrao: '1',
          avatar: 'orquidea',
          tipo: 'empresa',
          senha: loginSenha
        };
        setUsuariosCadastrados((prev) => {
          const jaExiste = prev.some((item) => item.email.toLowerCase() === usuarioDemo.email.toLowerCase());
          return jaExiste ? prev : [...prev, usuarioDemo];
        });
        setUsuarioLogado(usuarioDemo);
        setModalAuthAberto(false);
        setTelaAtual('empresa');
        return;
      }

      setMsgErroLogin('⚠️ Conta não localizada. Verifique a matrícula ou senha corporativa.');
      return;
    }

    if (usuarioEncontrado && usuarioEncontrado.tipo === 'cidadao') {
      setUsuarioLogado(usuarioEncontrado);
      setModalAuthAberto(false);
      setTelaAtual('home_publica');
      return;
    }

    if (loginCpf === '123' && loginSenha === '123') {
      const usuarioDemo: Usuario = {
        nome: 'Abigail Pereira',
        cpf: loginCpf,
        whatsapp: '22999999999',
        email: 'abigail@gmail.com',
        distritoPadrao: '1',
        avatar: 'tartaruga',
        tipo: 'cidadao',
        senha: loginSenha
      };
      setUsuariosCadastrados((prev) => {
        const jaExiste = prev.some((item) => item.email.toLowerCase() === usuarioDemo.email.toLowerCase());
        return jaExiste ? prev : [...prev, usuarioDemo];
      });
      setUsuarioLogado(usuarioDemo);
      setModalAuthAberto(false);
      setTelaAtual('home_publica');
      return;
    }

    setMsgErroLogin('⚠️ Conta de cidadão não cadastrada neste dispositivo. Clique na aba ao lado para criar seu perfil.');
  };

  const [menuPerfilAberto, setMenuPerfilAberto] = useState(false);
  const [modalEditarPerfilAberto, setModalEditarPerfilAberto] = useState(false);

  const historicoSolicitacoes = usuarioLogado
    ? denuncias.filter((item) => item.cpfSolicitante === usuarioLogado.cpf).slice(0, 3)
    : denuncias.slice(0, 3);

  const [editNome, setEditNome] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAvatar, setEditAvatar] = useState('sem_foto');

  useEffect(() => {
    if (usuarioLogado) {
      setEditNome(usuarioLogado.nome);
      setEditEmail(usuarioLogado.email);
      setEditAvatar(usuarioLogado.avatar);
    }
  }, [modalEditarPerfilAberto, usuarioLogado]);

  const handleSalvarAlteracoesPerfil = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNome || !editEmail) return;

    if (usuarioLogado) {
      setUsuarioLogado({
        ...usuarioLogado,
        nome: editNome,
        email: editEmail,
        avatar: editAvatar
      });
    }
    setModalEditarPerfilAberto(false);
  };

  const pageShell = altoContraste
    ? 'bg-[#0B132B] text-slate-100'
    : 'bg-[#EBF3FC] text-slate-800';

  const usuarioEmpresa = usuarioLogado?.tipo === 'empresa';

  useEffect(() => {
    if (usuarioEmpresa && telaAtual !== 'empresa') {
      setTelaAtual('empresa');
    }
  }, [usuarioEmpresa, telaAtual]);

  const togglePerfil = () => {
    setMenuPerfilAberto((prev) => {
      const proximo = !prev;
      if (proximo) setShowAccessibilityMenu(false);
      return proximo;
    });
  };

  const resetarSessaoPadrao = () => {
    setUsuarioLogado(null);
    setCurrentView('home');
    setTelaAtual('home_publica');
    setStatusFiltro('todos');
    setBuscaPedido('');
    setMenuPerfilAberto(false);
    setShowAccessibilityMenu(false);
    setModalAuthAberto(false);
    setAbaAuth('login');
    setLoginCpf('');
    setLoginSenha('');
    setShowPassword(false);
    setShowSignupPassword(false);
    setMsgErroLogin('');
    setMsgErroCadastro('');
    setErrosCadastro({});
    setFormNome('');
    setFormCpf('');
    setFormWhatsApp('');
    setFormEmail('');
    setFormSenha('');
    setFormMatricula('');
  };

  const abrirMeusPedidos = () => {
    setMenuPerfilAberto(false);

    if (usuarioEmpresa) {
      setTelaAtual('empresa');
      return;
    }

    if (!usuarioLogado) {
      setAbaAuth('login');
      setModalAuthAberto(true);
      return;
    }

    setCurrentView('meus-pedidos');
  };

  const voltarParaInicio = () => {
    setShowAccessibilityMenu(false);
    setMenuPerfilAberto(false);

    if (usuarioEmpresa) {
      setTelaAtual('empresa');
      return;
    }

    setCurrentView('home');
    setTelaAtual('home_publica');
  };

  const pedidosFiltrados = denuncias.filter((item) => {
    const filtroStatus = statusFiltro === 'todos' || item.status === statusFiltro;
    const termoBusca = buscaPedido.trim().toLowerCase();
    const filtroBusca =
      termoBusca.length === 0 ||
      item.id.toLowerCase().includes(termoBusca) ||
      item.bairro.toLowerCase().includes(termoBusca) ||
      item.rua.toLowerCase().includes(termoBusca) ||
      OCORRENCIAS_CONFIG[item.ocorrencia]?.label.toLowerCase().includes(termoBusca);

    return filtroStatus && filtroBusca;
  });

  const resumoPedidos = {
    total: denuncias.length,
    analise: denuncias.filter((item) => ['analise', 'triagem'].includes(item.status)).length,
    manutencao: denuncias.filter((item) => ['manutencao', 'campo'].includes(item.status)).length,
    finalizados: denuncias.filter((item) => ['finalizado', 'concluido'].includes(item.status)).length,
  };

  const subtleInput = altoContraste
    ? 'border-slate-600 bg-slate-800 text-slate-50 placeholder:text-slate-400'
    : 'border-sky-100 bg-sky-50/70 text-slate-800 placeholder:text-slate-400';

  return (
    <div
      className={`min-h-screen transition-all duration-300 ${pageShell} ${espacamentoTexto ? 'tracking-[0.08em]' : 'tracking-normal'} ${
        fonteDislexia ? 'font-["Trebuchet_MS","Segoe_UI",sans-serif]' : 'font-sans'
      }`}
      style={{
        letterSpacing: espacamentoTexto ? '0.08em' : 'normal',
        lineHeight: espacamentoTexto ? 2 : 1.6,
        filter: modoDaltonismo ? 'contrast(1.25) saturate(1.4) hue-rotate(10deg)' : 'none',
        fontFamily: fonteDislexia ? '"Trebuchet MS", "Segoe UI", sans-serif' : undefined,
        cursor: cursorGigante ? 'cell' : 'default',
        backgroundColor: altoContraste ? '#020817' : undefined,
      }}
    >
      {googleClientId && (
        <GoogleOAuthProvider clientId={googleClientId}>
          <GoogleLoginBridge
            onLoginReady={setGoogleLogin}
            onSuccess={handleGoogleLoginSuccess}
            onError={() => setMsgErroLogin('Falha ao autenticar com o Google.')}
          />
        </GoogleOAuthProvider>
      )}
      <header
        className={`${altoContraste ? 'border-b border-slate-700 bg-slate-900' : 'border-b border-sky-100 bg-white/90'} relative z-50 px-6 py-4 backdrop-blur-sm`}
        aria-label="Cabo Frio Digital - Portal Integrado de Serviços Municipais"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => (usuarioEmpresa ? setTelaAtual('empresa') : voltarParaInicio())}
            className="flex items-center gap-3 text-left transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
            aria-label="Voltar para a página inicial"
            title="Cabo Frio Digital - Portal Integrado de Serviços Municipais"
            disabled={usuarioEmpresa}
          >
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-sky-600 via-cyan-500 to-amber-400 text-[10px] font-black text-white shadow-[0_8px_22px_rgba(14,116,144,0.22)] ring-2 ${altoContraste ? 'ring-sky-300/70' : 'ring-white/70'}`}
              aria-hidden="true"
            >
              CF
            </div>
            <div>
              <h1 className={`font-black tracking-tight ${altoContraste ? 'text-sky-200' : 'text-blue-900'}`}>Cabo Frio Digital</h1>
              <p className={`text-xs font-medium ${altoContraste ? 'text-slate-300' : 'text-slate-500'}`}>A cidade inteira na palma da sua mão.</p>
            </div>
          </button>

          <div className="flex items-center gap-3">
            <AccessibilityMenu
              isDarkMode={altoContraste}
              setIsDarkMode={setAltoContraste}
              daltonismMode={modoDaltonismo}
              setDaltonismMode={setModoDaltonismo}
              setFontSize={setTamanhoFonte}
              textSpacing={espacamentoTexto}
              setTextSpacing={setEspacamentoTexto}
              dyslexiaFont={fonteDislexia}
              setDyslexiaFont={setFonteDislexia}
              largeCursor={cursorGigante}
              setLargeCursor={setCursorGigante}
              isOpen={showAccessibilityMenu}
              setIsOpen={(next) => {
                setShowAccessibilityMenu(next);
                if (next) setMenuPerfilAberto(false);
              }}
            />

            {usuarioLogado ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={togglePerfil}
                  className={`${buttonHoverClass} flex items-center gap-2 rounded-full border px-3 py-1.5 text-gray-900 ${altoContraste ? 'border-slate-600 bg-slate-800 text-slate-100' : 'border-sky-100 bg-sky-50 text-slate-800'}`}
                  aria-expanded={menuPerfilAberto}
                  aria-controls="menu-perfil-usuario"
                >
                  <span>{AVATARES_PADRAO.find((a) => a.id === usuarioLogado.avatar)?.url || '👤'}</span>
                  <span className="text-xs font-black">{usuarioLogado.nome}</span>
                </button>

                {menuPerfilAberto && (
                  <div id="menu-perfil-usuario" className={`absolute right-0 top-12 z-50 w-64 rounded-2xl border p-3 shadow-2xl ${altoContraste ? 'border-slate-700 bg-slate-900' : 'border-sky-100 bg-white'}`}>
                    <div className={`mb-1 border-b px-3 py-2 ${altoContraste ? 'border-slate-700' : 'border-sky-100'}`}>
                      <span className={`block text-[10px] font-bold uppercase tracking-wider ${altoContraste ? 'text-slate-400' : 'text-slate-400'}`}>Sua Conta Ativa</span>
                      <span className={`mt-0.5 block truncate text-xs font-black ${altoContraste ? 'text-slate-50' : 'text-slate-900'}`}>{usuarioLogado.email}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModalEditarPerfilAberto(true);
                        setMenuPerfilAberto(false);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold ${altoContraste ? 'text-slate-100 hover:bg-slate-800' : 'text-slate-700 hover:bg-sky-50'}`}
                    >
                      📝 Modificar Meus Dados
                    </button>
                    {!usuarioEmpresa && (
                      <button
                        type="button"
                        onClick={abrirMeusPedidos}
                        className={`mt-1 flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold ${altoContraste ? 'text-slate-100 hover:bg-slate-800' : 'text-slate-700 hover:bg-sky-50'}`}
                      >
                        📋 Meus Pedidos Cadastrados
                      </button>
                    )}
                    <button type="button" onClick={resetarSessaoPadrao} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-red-500 ${altoContraste ? 'hover:bg-red-950/30' : 'hover:bg-red-50'}`}><X size={14} /> Sair da Conta</button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setAbaAuth('login'); setModalAuthAberto(true); }}
                className={`${buttonHoverClass} rounded-full bg-gradient-to-r from-blue-900 via-sky-800 to-cyan-700 px-4 py-2 text-xs font-black text-white shadow-[0_10px_20px_rgba(37,99,235,0.25)]`}
              >
                Entrar / Criar Conta
              </button>
            )}
          </div>
        </div>
        <div className="mt-4 h-1.5 w-full rounded-full bg-gradient-to-r from-[#0B00B8] via-[#00B4D8] via-[#00C853] via-[#FFD600] via-[#FF6D00] to-[#D50000]" />
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        {usuarioEmpresa && telaAtual === 'empresa' && (
          <PainelEmpresaReal setTelaAtual={setTelaAtual} denuncias={denuncias} setDenuncias={setDenuncias} isDarkMode={altoContraste} />
        )}

        {!usuarioEmpresa && currentView === 'home' && telaAtual === 'home_publica' && (
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="my-4 text-center">
              <h2 className={`text-2xl font-black tracking-tight ${altoContraste ? 'text-sky-200' : 'text-blue-950'}`}>
                Central de Serviços
              </h2>
              <p className={`mx-auto mt-2 max-w-xl text-sm font-semibold ${altoContraste ? 'text-slate-300' : 'text-slate-600'}`}>
                Abra chamados de iluminação.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <button
                type="button"
                onClick={() => usuarioLogado ? setTelaAtual('nova_denuncia') : setModalAuthAberto(true)}
                disabled={Boolean(usuarioEmpresa)}
                className={`${buttonHoverClass} flex h-44 flex-col justify-between rounded-2xl border-2 p-6 text-left shadow-[0_18px_35px_rgba(14,116,144,0.12)] hover:shadow-[0_20px_38px_rgba(14,116,144,0.22)] disabled:cursor-not-allowed disabled:opacity-40 ${altoContraste ? 'border-sky-700 bg-[#1C2541] hover:border-sky-400 hover:bg-[#24385b]' : 'border-sky-100 bg-white hover:border-sky-500 hover:bg-sky-50'}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-900 to-sky-700 text-amber-300 shadow-md"><Lightbulb size={20} /></div>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-black ${altoContraste ? 'bg-sky-900/70 text-sky-200' : 'bg-sky-100 text-blue-700'}`}>Prioridade</span>
                </div>
                <div>
                  <h3 className={`text-lg font-black ${altoContraste ? 'text-sky-200' : 'text-blue-900'}`}>Iluminação Pública</h3>
                  <p className={`mt-1 text-xs ${altoContraste ? 'text-slate-300' : 'text-slate-500'}`}>Solicite reparos de lâmpadas apagadas ou fiação danificada no poste da sua rua.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTelaAtual('assistente')}
                className={`${buttonHoverClass} flex h-44 flex-col justify-between rounded-2xl border-2 p-6 text-left shadow-[0_18px_35px_rgba(14,116,144,0.12)] hover:shadow-[0_20px_38px_rgba(14,116,144,0.22)] ${altoContraste ? 'border-cyan-700 bg-[#1C2541] hover:border-cyan-400 hover:bg-[#24385b]' : 'border-cyan-100 bg-white hover:border-cyan-500 hover:bg-cyan-50'}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-600 to-sky-500 text-white shadow-md"><Bot size={20} /></div>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-black ${altoContraste ? 'bg-cyan-900/70 text-cyan-200' : 'bg-cyan-100 text-cyan-800'}`}>IA</span>
                </div>
                <div>
                  <h3 className={`text-lg font-black ${altoContraste ? 'text-sky-200' : 'text-blue-900'}`}>Assistente Virtual</h3>
                  <p className={`mt-1 text-xs ${altoContraste ? 'text-slate-300' : 'text-slate-500'}`}>Tire dúvidas sobre serviços municipais, turismo e utilidade pública de Cabo Frio.</p>
                </div>
              </button>

              <div className={`flex h-44 cursor-not-allowed flex-col justify-between rounded-2xl border border-dashed p-6 opacity-75 transition-colors ${altoContraste ? 'border-slate-700 bg-slate-900/70' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-center justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${altoContraste ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-400'}`}><AlertTriangle size={20} /></div>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-black ${altoContraste ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-600'}`}>Em breve</span>
                </div>
                <div>
                  <h3 className={`text-lg font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Veículos Abandonados</h3>
                  <p className={`mt-1 text-xs ${altoContraste ? 'text-slate-400' : 'text-slate-400'}`}>Módulo indisponível. Em receberá integração futura.</p>
                </div>
              </div>
            </div>

            {historicoSolicitacoes.length > 0 && (
              <div className={`mt-4 rounded-2xl border p-4 ${altoContraste ? 'border-slate-700 bg-slate-900' : 'border-sky-100 bg-white'}`}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className={`text-sm font-black ${altoContraste ? 'text-sky-200' : 'text-blue-900'}`}>Histórico de chamados</h3>
                  <span className={`text-[10px] font-black uppercase tracking-[0.12em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>
                    Recentes
                  </span>
                </div>
                <div className="space-y-2">
                  {historicoSolicitacoes.map((item) => (
                    <div key={item.id} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${altoContraste ? 'border-slate-700 bg-slate-800' : 'border-sky-100 bg-sky-50'}`}>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.12em] text-blue-600">#{item.id}</p>
                        <p className={`text-xs font-bold ${altoContraste ? 'text-slate-100' : 'text-slate-700'}`}>{OCORRENCIAS_CONFIG[item.ocorrencia]?.label}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-black ${getStatusPedido(item.status).classes}`}>
                        {getStatusPedido(item.status).label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!usuarioEmpresa && currentView === 'meus-pedidos' && (
          <div className={`mx-auto max-w-6xl rounded-3xl border p-5 shadow-[0_18px_45px_rgba(14,116,144,0.08)] backdrop-blur-sm ${altoContraste ? 'border-slate-800 bg-slate-900 shadow-[0_18px_45px_rgba(2,6,23,0.8)]' : 'border-sky-100 bg-white/80'}`}>
            <div className="mb-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={voltarParaInicio}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-black ${altoContraste ? 'border-slate-700 bg-slate-800 text-slate-100' : 'border-sky-100 bg-sky-50 text-sky-700'}`}
              >
                <ArrowLeft size={14} />
                Voltar para o Início
              </button>
            </div>

            <div className="mb-5 flex items-end justify-between gap-3">
              <div>
                <p className={`text-[10px] font-extrabold uppercase tracking-[0.18em] ${altoContraste ? 'text-amber-400' : 'text-blue-600'}`}>ACOMPANHAMENTO</p>
                <h3 className={`mt-1 text-2xl font-black ${altoContraste ? 'text-white' : 'text-blue-900'}`}>Meus Pedidos Cadastrados</h3>
              </div>

              <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${altoContraste ? 'bg-slate-800 text-slate-200' : 'bg-sky-100 text-blue-700'}`}>
                {denuncias.length} chamados
              </span>
            </div>

            <div className="mb-5 grid gap-3 md:grid-cols-4">
              <div className={`rounded-2xl border p-4 ${altoContraste ? 'border-slate-800 bg-slate-950' : 'border-sky-100 bg-sky-50'}`}>
                <div className={`text-[10px] font-black uppercase tracking-[0.18em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>Total</div>
                <div className={`mt-2 text-2xl font-black ${altoContraste ? 'text-slate-100' : 'text-slate-900'}`}>{resumoPedidos.total}</div>
              </div>
              <div className={`rounded-2xl border p-4 ${altoContraste ? 'border-slate-800 bg-slate-950' : 'border-sky-100 bg-sky-50'}`}>
                <div className={`text-[10px] font-black uppercase tracking-[0.18em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>Em Análise</div>
                <div className={`mt-2 text-2xl font-black ${altoContraste ? 'text-slate-100' : 'text-blue-600'}`}>{resumoPedidos.analise}</div>
              </div>
              <div className={`rounded-2xl border p-4 ${altoContraste ? 'border-slate-800 bg-slate-950' : 'border-sky-100 bg-sky-50'}`}>
                <div className={`text-[10px] font-black uppercase tracking-[0.18em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>Em Manutenção</div>
                <div className={`mt-2 text-2xl font-black ${altoContraste ? 'text-slate-100' : 'text-amber-600'}`}>{resumoPedidos.manutencao}</div>
              </div>
              <div className={`rounded-2xl border p-4 ${altoContraste ? 'border-slate-800 bg-slate-950' : 'border-sky-100 bg-sky-50'}`}>
                <div className={`text-[10px] font-black uppercase tracking-[0.18em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>Finalizados</div>
                <div className={`mt-2 text-2xl font-black ${altoContraste ? 'text-slate-100' : 'text-emerald-600'}`}>{resumoPedidos.finalizados}</div>
              </div>
            </div>

            <div className={`mb-5 rounded-2xl border p-4 ${altoContraste ? 'border-slate-700 bg-slate-800' : 'border-sky-100 bg-white'}`}>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap gap-2">
                  {(['todos', 'analise', 'manutencao', 'finalizado'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFiltro(status)}
                      className={`rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] ${statusFiltro === status
                        ? 'bg-blue-900 text-white'
                        : altoContraste
                          ? 'bg-slate-700 text-slate-200'
                          : 'bg-slate-100 text-slate-600'}`}
                    >
                      {status === 'todos' ? 'Todos' : status === 'analise' ? 'Em Análise' : status === 'manutencao' ? 'Em Manutenção' : 'Finalizado'}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={buscaPedido}
                  onChange={(e) => setBuscaPedido(e.target.value)}
                  placeholder="Buscar por protocolo, bairro ou rua"
                  className={`w-full max-w-xs rounded-xl border px-3 py-2 text-xs font-medium ${altoContraste ? 'border-slate-600 bg-slate-700 text-slate-100 placeholder:text-slate-400' : 'border-sky-100 bg-sky-50 text-slate-700 placeholder:text-slate-400'}`}
                />
              </div>
            </div>

            {pedidosFiltrados.length === 0 ? (
              <div className={`rounded-2xl border border-dashed p-8 text-center text-sm ${altoContraste ? 'border-slate-600 text-slate-400' : 'border-slate-300 text-slate-500'}`}>
                Nenhum pedido encontrado para os filtros atuais.
              </div>
            ) : (
              <div className="space-y-3">
                {pedidosFiltrados.map((item) => {
                  const statusMeta = getStatusPedido(item.status);
                  return (
                    <div
                      key={item.id}
                      className={`grid gap-3 rounded-2xl border p-4 md:grid-cols-[1.4fr_1fr_1fr_0.8fr] ${altoContraste ? 'border-slate-700 bg-slate-800' : 'border-sky-100 bg-sky-50/80'}`}
                    >
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-[0.12em] text-blue-600">#{item.id}</div>
                        <div className={`mt-1 text-sm font-black ${altoContraste ? 'text-slate-100' : 'text-slate-800'}`}>
                          {OCORRENCIAS_CONFIG[item.ocorrencia]?.label}
                        </div>
                      </div>

                      <div>
                        <div className={`text-[10px] font-bold uppercase tracking-[0.12em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>Local</div>
                        <div className={`mt-1 text-sm font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>
                          {item.bairro} - {item.rua}
                        </div>
                      </div>

                      <div>
                        <div className={`text-[10px] font-bold uppercase tracking-[0.12em] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>Envio</div>
                        <div className={`mt-1 text-sm font-semibold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>
                          {item.dataCriacao}
                        </div>
                        <div className={`mt-1 text-[11px] ${altoContraste ? 'text-slate-400' : 'text-slate-500'}`}>
                          Prazo: Até 10 dias úteis
                        </div>
                      </div>

                      <div className="flex items-center justify-end">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-black ${statusMeta.classes}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {!usuarioEmpresa && telaAtual === 'assistente' && (
          <div className="mx-auto max-w-2xl space-y-4">
            <button
              type="button"
              onClick={voltarParaInicio}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-black ${altoContraste ? 'border-slate-700 bg-slate-800 text-slate-100' : 'border-sky-100 bg-sky-50 text-sky-700'}`}
            >
              <ArrowLeft size={14} />
              Voltar para o Início
            </button>
            <ChatIA />
          </div>
        )}

        {!usuarioEmpresa && telaAtual === 'nova_denuncia' && usuarioLogado && (
          <FormularioReal
            usuarioLogado={usuarioLogado}
            setTelaAtual={setTelaAtual}
            setDenuncias={setDenuncias}
            denuncias={denuncias}
            isDarkMode={altoContraste}
            onVoltarParaAcompanhamento={voltarParaInicio}
            onCancelarFormulario={() => {
              setCurrentView('home');
              setTelaAtual('home_publica');
              setStatusFiltro('todos');
              setBuscaPedido('');
            }}
          />
        )}

        {isFormOpen && modalNovaSolicitacaoAberto && usuarioLogado && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="relative w-full max-w-3xl">
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setModalNovaSolicitacaoAberto(false);
                }}
                className="absolute -right-2 -top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg"
                aria-label="Fechar formulário"
              >
                <X size={18} />
              </button>

              <FormularioReal
                usuarioLogado={usuarioLogado}
                setTelaAtual={setTelaAtual}
                setDenuncias={setDenuncias}
                denuncias={denuncias}
                isDarkMode={altoContraste}
                onVoltarParaAcompanhamento={() => {
                  setIsFormOpen(false);
                  setModalNovaSolicitacaoAberto(false);
                  voltarParaInicio();
                }}
                onCancelarFormulario={() => {
                  setIsFormOpen(false);
                  setModalNovaSolicitacaoAberto(false);
                  setCurrentView('home');
                  setTelaAtual('home_publica');
                  setStatusFiltro('todos');
                  setBuscaPedido('');
                }}
              />
            </div>
          </div>
        )}
      </main>

      {modalEditarPerfilAberto && usuarioLogado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl ${altoContraste ? 'border-slate-700 bg-slate-900' : 'border-sky-100 bg-white'}`}>
            <button type="button" onClick={() => setModalEditarPerfilAberto(false)} className={`absolute right-4 top-4 ${altoContraste ? 'text-slate-400' : 'text-slate-400'}`}><X size={20} /></button>
            <h3 className={`mb-4 text-lg font-black ${altoContraste ? 'text-sky-200' : 'text-slate-900'}`}>Modificar Dados</h3>

            <form onSubmit={handleSalvarAlteracoesPerfil} className="space-y-3 text-left">
              <div>
                <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Nome</label>
                <input type="text" value={editNome} onChange={e => setEditNome(e.target.value)} className={`w-full rounded-xl border p-2 text-xs ${subtleInput}`} />
              </div>
              <div>
                <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>E-mail</label>
                <input type="email" value={editEmail} onChange={e => setEditEmail(e.target.value)} className={`w-full rounded-xl border p-2 text-xs ${subtleInput}`} />
              </div>

              <div>
                <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Avatar</label>
                <div className="grid grid-cols-5 gap-1">
                  {AVATARES_PADRAO.map(av => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setEditAvatar(av.id)}
                      className={`rounded-xl border-2 p-2 text-center text-lg ${editAvatar === av.id ? (altoContraste ? 'border-sky-400 bg-sky-900/60' : 'border-blue-600 bg-blue-50') : altoContraste ? 'border-slate-700 bg-slate-800' : 'border-slate-100 bg-slate-50'}`}
                      title={av.label}
                    >
                      {av.url}
                    </button>
                  ))}
                </div>
              </div>

              <button type="submit" className="mt-4 w-full rounded-xl bg-gradient-to-r from-blue-900 to-sky-700 py-2.5 text-xs font-black text-white">Salvar Alterações</button>
            </form>
          </div>
        </div>
      )}

      {modalAuthAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className={`relative w-full max-w-md rounded-2xl border p-6 shadow-2xl ${altoContraste ? 'border-slate-700 bg-slate-900' : 'border-sky-100 bg-white'}`}>
            <button
              type="button"
              aria-label="Fechar janela de acesso"
              onClick={() => setModalAuthAberto(false)}
              className={`absolute top-4 right-4 z-10 text-slate-400 transition-colors hover:text-slate-600 ${altoContraste ? 'text-slate-400 hover:text-slate-200' : ''}`}
            >
              <X size={20} />
            </button>

            <div className={`mb-4 flex border-b text-xs font-bold ${altoContraste ? 'border-slate-700' : 'border-sky-100'}`}>
              <button type="button" onClick={() => setAbaAuth('login')} className={`flex-1 border-b-2 pb-2 ${abaAuth === 'login' ? (altoContraste ? 'border-sky-400 text-sky-300' : 'border-blue-600 text-blue-600') : (altoContraste ? 'border-transparent text-slate-400' : 'border-transparent text-slate-400')}`}>Acessar Conta</button>
              <button type="button" onClick={() => setAbaAuth('cadastro')} className={`flex-1 border-b-2 pb-2 ${abaAuth === 'cadastro' ? (altoContraste ? 'border-sky-400 text-sky-300' : 'border-blue-600 text-blue-600') : (altoContraste ? 'border-transparent text-slate-400' : 'border-transparent text-slate-400')}`}>Criar Novo Perfil</button>
            </div>

            {abaAuth === 'login' ? (
              <form noValidate onSubmit={handleLogin} className="space-y-4">
                <div className={`flex gap-2 rounded-xl p-1 text-[10px] font-bold ${altoContraste ? 'bg-slate-800' : 'bg-slate-100'}`}>
                  <button type="button" onClick={() => setTipoAcessoLogin('cidadao')} className={`${buttonHoverClass} flex-1 rounded-md py-1 ${tipoAcessoLogin === 'cidadao' ? 'bg-gradient-to-r from-blue-900 to-sky-700 text-white' : (altoContraste ? 'text-slate-300' : 'text-slate-500')}`}>Cidadão</button>
                  <button type="button" onClick={() => setTipoAcessoLogin('empresa')} className={`${buttonHoverClass} flex-1 rounded-md py-1 ${tipoAcessoLogin === 'empresa' ? 'bg-gradient-to-r from-blue-900 to-sky-700 text-white' : (altoContraste ? 'text-slate-300' : 'text-slate-500')}`}>Empresa</button>
                </div>

                {msgErroLogin && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
                    {msgErroLogin}
                  </div>
                )}

                <div>
                  <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>E-mail ou CPF</label>
                  <input
                    type="text"
                    value={loginCpf}
                    onChange={(e) => {
                      setLoginCpf(e.target.value.trim());
                      limparErrosAutenticacao();
                    }}
                    className={`w-full rounded-xl border p-2 text-xs ${subtleInput}`}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Senha</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={loginSenha}
                      onChange={(e) => {
                        setLoginSenha(e.target.value.trim());
                        limparErrosAutenticacao();
                      }}
                      className={`w-full rounded-xl border p-2 pr-10 text-xs ${subtleInput}`}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className={`absolute right-3 top-1/2 -translate-y-1/2 text-sm ${altoContraste ? 'text-slate-300' : 'text-slate-500'}`}
                    >
                      {showPassword ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>
                <div className={`flex items-center gap-2 text-xs ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>
                  <input id="remember" type="checkbox" checked={lembrarMe} onChange={e => setLembrarMe(e.target.checked)} />
                  <label htmlFor="remember">Lembrar-me neste dispositivo</label>
                </div>

                <button
                  type="button"
                  onClick={iniciarLoginGoogle}
                  className={`${buttonHoverClass} flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-black text-slate-700`}
                >
                  <span aria-hidden="true">G</span>
                  Entrar com o Google
                </button>

                <div className="relative my-2">
                  <div className={`absolute inset-0 flex items-center ${altoContraste ? 'text-slate-500' : 'text-slate-300'}`}>
                    <div className={`w-full border-t ${altoContraste ? 'border-slate-700' : 'border-slate-200'}`} />
                  </div>
                  <div className="relative flex justify-center">
                    <span className={`bg-white px-2 text-[10px] font-black uppercase tracking-[0.12em] ${altoContraste ? 'bg-slate-900 text-slate-400' : 'text-slate-400'}`}>
                      ou continue com
                    </span>
                  </div>
                </div>

                <button type="submit" className={`${buttonHoverClass} w-full rounded-xl bg-gradient-to-r from-blue-900 to-sky-700 py-2.5 text-xs font-black text-white`}>Entrar no Sistema</button>
              </form>
            ) : (
              <form noValidate onSubmit={handleCadastro} className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
                <div className={`flex gap-2 rounded-xl p-1 text-[10px] font-bold ${altoContraste ? 'bg-slate-800' : 'bg-slate-100'}`}>
                  <button type="button" onClick={() => setTipoAcessoCadastro('cidadao')} className={`${buttonHoverClass} flex-1 rounded-md py-1 ${tipoAcessoCadastro === 'cidadao' ? 'bg-gradient-to-r from-blue-900 to-sky-700 text-white' : (altoContraste ? 'text-slate-300' : 'text-slate-500')}`}>Cidadão</button>
                  <button type="button" onClick={() => setTipoAcessoCadastro('empresa')} className={`${buttonHoverClass} flex-1 rounded-md py-1 ${tipoAcessoCadastro === 'empresa' ? 'bg-gradient-to-r from-blue-900 to-sky-700 text-white' : (altoContraste ? 'text-slate-300' : 'text-slate-500')}`}>Empresa</button>
                </div>

                {msgErroCadastro && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
                    {msgErroCadastro}
                  </div>
                )}

                <div>
                  <label className={`mb-0.5 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Nome Completo *</label>
                  <input
                    type="text"
                    value={formNome}
                    onChange={(e) => {
                      setFormNome(e.target.value.replace(/[^A-Za-zÀ-ÿ\s]/g, '').slice(0, 80));
                      limparErrosAutenticacao();
                    }}
                    className={`w-full rounded-xl border p-2 text-xs ${errosCadastro.nome ? 'border-red-500 bg-red-50' : subtleInput}`}
                    required
                  />
                  {errosCadastro.nome && <p className="mt-1 text-[10px] font-bold text-red-600">{errosCadastro.nome}</p>}
                </div>

                {tipoAcessoCadastro === 'cidadao' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={`mb-0.5 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>CPF *</label>
                      <input
                        type="text"
                        maxLength={14}
                        value={formCpf}
                        onChange={(e) => handleCpfChange(e.target.value)}
                        className={`w-full rounded-xl border p-2 text-xs ${errosCadastro.cpf ? 'border-red-500 bg-red-50' : subtleInput}`}
                        required
                      />
                      {errosCadastro.cpf && <p className="mt-1 text-[10px] font-bold text-red-600">{errosCadastro.cpf}</p>}
                    </div>
                    <div>
                      <label className={`mb-0.5 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>WhatsApp *</label>
                      <input
                        type="tel"
                        value={formWhatsApp}
                        onChange={(e) => handleWhatsAppChange(e.target.value)}
                        maxLength={15}
                        className={`w-full rounded-xl border p-2 text-xs ${errosCadastro.whatsapp ? 'border-red-500 bg-red-50' : subtleInput}`}
                        required
                      />
                      {errosCadastro.whatsapp && <p className="mt-1 text-[10px] font-bold text-red-600">{errosCadastro.whatsapp}</p>}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className={`mb-0.5 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Matrícula Funcional *</label>
                    <input
                      type="text"
                      value={formMatricula}
                      onChange={(e) => {
                        setFormMatricula(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 10));
                        limparErrosAutenticacao();
                      }}
                      minLength={4}
                      maxLength={10}
                      pattern="[A-Za-z0-9]{4,10}"
                      className={`w-full rounded-xl border p-2 text-xs ${errosCadastro.matricula ? 'border-red-500 bg-red-50' : subtleInput}`}
                      required
                    />
                    {errosCadastro.matricula && <p className="mt-1 text-[10px] font-bold text-red-600">{errosCadastro.matricula}</p>}
                  </div>
                )}

                <div>
                  <label className={`mb-0.5 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>E-mail *</label>
                  <input type="email" value={formEmail} onChange={e => { setFormEmail(e.target.value); limparErrosAutenticacao(); }} className={`w-full rounded-xl border p-2 text-xs ${errosCadastro.email ? 'border-red-500 bg-red-50' : subtleInput}`} required />
                  {errosCadastro.email && <p className="mt-1 text-[10px] font-bold text-red-600">{errosCadastro.email}</p>}
                </div>
                <div>
                  <label className={`mb-0.5 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Senha *</label>
                  <div className="relative">
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      value={formSenha}
                      onChange={(e) => {
                        setFormSenha(e.target.value.trim());
                        limparErrosAutenticacao();
                      }}
                      className={`w-full rounded-xl border p-2 pr-10 text-xs ${errosCadastro.senha ? 'border-red-500 bg-red-50' : subtleInput}`}
                      required
                    />
                    <button
                      type="button"
                      aria-label={showSignupPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      onClick={() => setShowSignupPassword((prev) => !prev)}
                      className={`absolute right-3 top-1/2 -translate-y-1/2 text-sm ${altoContraste ? 'text-slate-300' : 'text-slate-500'}`}
                    >
                      {showSignupPassword ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                  {errosCadastro.senha && (
                    <p className="mt-1 text-[10px] font-bold text-red-600">{errosCadastro.senha}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={iniciarLoginGoogle}
                  className={`${buttonHoverClass} flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-black text-slate-700`}
                >
                  <span aria-hidden="true">G</span>
                  Entrar com o Google
                </button>

                <div className="relative my-2">
                  <div className={`absolute inset-0 flex items-center ${altoContraste ? 'text-slate-500' : 'text-slate-300'}`}>
                    <div className={`w-full border-t ${altoContraste ? 'border-slate-700' : 'border-slate-200'}`} />
                  </div>
                  <div className="relative flex justify-center">
                    <span className={`bg-white px-2 text-[10px] font-black uppercase tracking-[0.12em] ${altoContraste ? 'bg-slate-900 text-slate-400' : 'text-slate-400'}`}>
                      ou continue com
                    </span>
                  </div>
                </div>

                {tipoAcessoCadastro === 'cidadao' && (
                  <>
                    <div>
                      <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Selecione seu Avatar da Fauna/Flora Regional</label>
                      <div className="grid grid-cols-5 gap-1">
                        {AVATARES_PADRAO.map(av => (
                          <button key={av.id} type="button" onClick={() => setAvatarSelecionado(av.id)} className={`${buttonHoverClass} rounded-xl border-2 p-2 text-center text-lg ${avatarSelecionado === av.id ? (altoContraste ? 'border-sky-400 bg-sky-900/50' : 'border-blue-600 bg-blue-50') : altoContraste ? 'border-slate-700 bg-slate-800' : 'border-slate-100 bg-slate-50'}`} title={av.label}>{av.url}</button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Seu Distrito Padrão *</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setFormDistrito('1')} className={`${buttonHoverClass} rounded-xl border p-2 text-xs font-bold ${formDistrito === '1' ? (altoContraste ? 'border-sky-400 bg-sky-900/50 text-sky-100' : 'border-blue-600 bg-blue-50 text-blue-700') : (altoContraste ? 'border-slate-700 bg-slate-800 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600')}`}>1º Distrito - Sede</button>
                        <button type="button" onClick={() => setFormDistrito('2')} className={`${buttonHoverClass} rounded-xl border p-2 text-xs font-bold ${formDistrito === '2' ? (altoContraste ? 'border-sky-400 bg-sky-900/50 text-sky-100' : 'border-blue-600 bg-blue-50 text-blue-700') : (altoContraste ? 'border-slate-700 bg-slate-800 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600')}`}>2º Distrito - Tamoios</button>
                      </div>
                    </div>
                  </>
                )}

                {tipoAcessoCadastro === 'empresa' && (
                  <div>
                    <label className={`mb-1 block text-xs font-bold ${altoContraste ? 'text-slate-200' : 'text-slate-700'}`}>Setor / Departamento *</label>
                    <div className="grid grid-cols-1 gap-2">
                      <button type="button" className={`${buttonHoverClass} rounded-xl border p-2 text-xs font-bold ${altoContraste ? 'border-sky-400 bg-sky-900/50 text-sky-100' : 'border-blue-600 bg-blue-50 text-blue-700'}`}>
                        Operação
                      </button>
                    </div>
                  </div>
                )}
                <button type="submit" className={`${buttonHoverClass} mt-2 w-full rounded-xl bg-gradient-to-r from-blue-900 to-sky-700 py-2.5 text-xs font-black text-white`}>Salvar Perfil e Avançar</button>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

function FormularioReal({ usuarioLogado, setDenuncias, denuncias, isDarkMode, onVoltarParaAcompanhamento, onCancelarFormulario }: any) {
  const [distrito, setDistrito] = useState<Distrito>(usuarioLogado.distritoPadrao);
  const [bairro, setBairro] = useState('');
  const [rua, setRua] = useState('');
  const [ref, setRef] = useState('');
  const [poste, setPoste] = useState('');
  const [observacao, setObservacao] = useState('');
  const [ocorrencia, setOcorrencia] = useState<TipoOcorrencia | null>(null);
  const [errosSolicitacao, setErrosSolicitacao] = useState<Record<string, string>>({});
  const [sucesso, setSucesso] = useState(false);
  const [ultimoProtocolo, setUltimoProtocolo] = useState<any>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);

  useEffect(() => { setBairro(''); }, [distrito]);

  useEffect(() => {
    return () => {
      if (selectedFilePreview) {
        URL.revokeObjectURL(selectedFilePreview);
      }
    };
  }, [selectedFilePreview]);

  const limparFormulario = () => {
    setBairro('');
    setRua('');
    setRef('');
    setPoste('');
    setObservacao('');
    setOcorrencia(null);
    setErrosSolicitacao({});
    onCancelarFormulario?.();
  };

  // [MODIFICAÇÃO: mensagens dinâmicas de validação para cada campo da solicitação]
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const proximosErros: Record<string, string> = {};

    if (!bairro) proximosErros.bairro = 'Selecione o bairro antes de enviar.';
    if (!rua.trim()) proximosErros.rua = 'Informe a rua e o número do local.';
    if (!ref.trim()) proximosErros.ref = 'Descreva um ponto de referência do local.';
    if (!ocorrencia) proximosErros.ocorrencia = 'Selecione o tipo de defeito elétrico.';
    if (poste && !validarPoste(poste)) proximosErros.poste = 'Número do poste inválido. Use letras e números até 8 caracteres.';

    setErrosSolicitacao(proximosErros);
    if (Object.keys(proximosErros).length > 0) return;

    const ocorrenciaSelecionada: TipoOcorrencia = ocorrencia as TipoOcorrencia;
    const idUnico = `CF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nova: Denuncia = {
      id: idUnico,
      distrito,
      bairro,
      rua,
      referencia: ref,
      numeroPoste: poste || undefined,
      observacao: observacao.trim() || undefined,
      ocorrencia: ocorrenciaSelecionada,
      status: 'analise',
      dataCriacao: new Date().toLocaleDateString('pt-BR'),
      cpfSolicitante: usuarioLogado.cpf
    };

    const formData = new FormData();
    formData.append('cpf', usuarioLogado.cpf);
    formData.append('regiao', distrito === '1' ? 'Cabo Frio (Sede)' : 'Tamoios (2º Distrito)');
    formData.append('bairro', bairro);
    formData.append('rua', rua);
    formData.append('descricao', observacao.trim() || '');
    formData.append('tipoDefeito', ocorrenciaSelecionada);
    if (selectedFile) {
      formData.append('arquivo', selectedFile);
      formData.append('fotos', selectedFile.name);
    }

    try {
      await axios.post('http://localhost:3001/api/chamados', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
    } catch (error) {
      console.error('Erro ao enviar solicitação:', error);
    }

    setDenuncias([nova, ...denuncias]);
    setUltimoProtocolo(nova);
    setSucesso(true);
  };

  const panelStyle = isDarkMode
    ? 'border-slate-700 bg-slate-900 text-slate-100 shadow-[0_18px_45px_rgba(2,6,23,0.7)]'
    : 'border-sky-100 bg-white text-slate-800 shadow-[0_18px_45px_rgba(14,116,144,0.08)]';

  const inputStyle = isDarkMode
    ? 'border-slate-600 bg-slate-800 text-slate-50 placeholder:text-slate-400'
    : 'border-sky-100 bg-sky-50 text-slate-700 placeholder:text-slate-400';

  const labelStyle = isDarkMode ? 'text-slate-200' : 'text-slate-700';
  const mutedStyle = isDarkMode ? 'text-slate-300' : 'text-slate-500';

  if (sucesso && ultimoProtocolo) {
    return (
      <div className={`mx-auto max-w-md space-y-4 rounded-2xl border p-6 text-center ${isDarkMode ? 'border-emerald-700 bg-slate-900 shadow-[0_18px_45px_rgba(2,6,23,0.7)]' : 'border-emerald-200 bg-white shadow-[0_18px_45px_rgba(16,185,129,0.12)]'}`}>
        <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"><CheckCircle2 size={24} /></div>
        <h3 className="text-xl font-black text-emerald-600">Protocolo Transmitido!</h3>
        <p className={`text-xs ${mutedStyle}`}>Sua solicitação foi registrada com sucesso e enviada para a triagem da Comsercaf.</p>

        <div className={`space-y-2 rounded-xl border p-4 text-left ${isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-sky-100 bg-sky-50'}`}>
          <span className="rounded bg-blue-100 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-800">🎫 #{ultimoProtocolo.id}</span>
          <div className={`flex items-center gap-1.5 pt-1 text-xs font-black ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>
            <span>💡</span> Defeito: {OCORRENCIAS_CONFIG[ultimoProtocolo.ocorrencia as TipoOcorrencia]?.label}
          </div>
          <p className={`text-[11px] ${mutedStyle}`}>📍 Bairro: <strong>{ultimoProtocolo.bairro}</strong> - {ultimoProtocolo.rua}</p>
        </div>

        <p className={`text-[10px] ${isDarkMode ? 'text-slate-400' : 'text-slate-400'}`}>Prazo estimado de campo: até 10 dias úteis.</p>
        <button onClick={() => { setSucesso(false); onVoltarParaAcompanhamento?.(); }} className="w-full rounded-full bg-gradient-to-r from-blue-900 to-sky-700 py-2 text-xs font-black text-white">Voltar à Página Inicial</button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className={`rounded-2xl border p-6 ${panelStyle}`}>
        <h3 className={`mb-4 text-xl font-black ${isDarkMode ? 'text-sky-200' : 'text-sky-900'}`}>Solicitar Manutenção Elétrica</h3>
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>1. Escolha a Região da Ocorrência *</label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setDistrito('1')} className={`rounded-xl border p-2.5 text-xs font-bold ${distrito === '1' ? 'border-blue-900 bg-blue-900 text-white' : isDarkMode ? 'border-slate-600 bg-slate-800 text-slate-200' : 'border-sky-100 bg-sky-50 text-slate-700'}`}>📍 Cabo Frio (Sede)</button>
              <button type="button" onClick={() => setDistrito('2')} className={`rounded-xl border p-2.5 text-xs font-bold ${distrito === '2' ? 'border-blue-900 bg-blue-900 text-white' : isDarkMode ? 'border-slate-600 bg-slate-800 text-slate-200' : 'border-sky-100 bg-sky-50 text-slate-700'}`}>📍 Tamoios (2º Distrito)</button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>Bairro *</label>
              <select
                value={bairro}
                onChange={e => setBairro(e.target.value)}
                className={`w-full rounded-xl border p-2 text-xs font-semibold ${errosSolicitacao.bairro ? 'border-red-500 bg-red-50 text-red-700' : inputStyle}`}
              >
                <option value="">-- Selecione --</option>
                {BAIRROS_POR_DISTRITO[distrito].map(b => <option key={b} value={b}>{b}</option>)}
              </select>
              {errosSolicitacao.bairro && <p className="mt-1 text-[10px] font-bold text-red-600">{errosSolicitacao.bairro}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>Rua / Número Próximo *</label>
              <input
                type="text"
                value={rua}
                onChange={e => setRua(e.target.value)}
                className={`w-full rounded-xl border p-2 text-xs ${errosSolicitacao.rua ? 'border-red-500 bg-red-50 text-red-700' : inputStyle}`}
                placeholder="Ex: Rua Araruama, nº 40"
                required
              />
              {errosSolicitacao.rua && <p className="mt-1 text-[10px] font-bold text-red-600">{errosSolicitacao.rua}</p>}
            </div>
          </div>
          <div>
            <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>Ponto de Referência Fixo *</label>
            <input
              type="text"
              value={ref}
              onChange={e => setRef(e.target.value)}
              className={`w-full rounded-xl border p-2 text-xs ${errosSolicitacao.ref ? 'border-red-500 bg-red-50 text-red-700' : inputStyle}`}
              placeholder="Ex: Próximo à padaria"
              required
            />
            {errosSolicitacao.ref && <p className="mt-1 text-[10px] font-bold text-red-600">{errosSolicitacao.ref}</p>}
          </div>
          <div>
            <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>Número do Poste (Opcional)</label>
            <input
              type="text"
              value={poste}
              onChange={(e) => setPoste(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 8))}
              maxLength={8}
              pattern="[A-Za-z0-9]{1,8}"
              className={`w-full rounded-xl border p-2 text-xs ${errosSolicitacao.poste ? 'border-red-500 bg-red-50 text-red-700' : inputStyle}`}
              placeholder="Etiqueta amarela no poste"
            />
            {errosSolicitacao.poste && <p className="mt-1 text-[10px] font-bold text-red-600">{errosSolicitacao.poste}</p>}
          </div>

          <div className="space-y-2">
            <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>
              Anexar Evidência Visual (Opcional)
            </label>
            <label className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-4 text-center transition-colors hover:bg-slate-100 ${isDarkMode ? 'border-slate-700 bg-slate-900/50 hover:bg-slate-800/70' : ''}`}>
              <span className="mb-2 text-lg">📷</span>
              <span className={`text-xs font-semibold ${isDarkMode ? 'text-slate-200' : 'text-slate-600'}`}>
                Adicione uma foto ou vídeo curto do poste ou do local apagado para ajudar a equipe técnica a identificar o problema mais rápido.
              </span>
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);

                  if (file && file.type.startsWith('image/')) {
                    const previewUrl = URL.createObjectURL(file);
                    setSelectedFilePreview(previewUrl);
                  } else {
                    setSelectedFilePreview(null);
                  }
                }}
              />
            </label>
            {selectedFilePreview && (
              <div className="mt-2 overflow-hidden rounded-xl border border-sky-100 bg-sky-50/50 p-2">
                <img src={selectedFilePreview} alt="Preview da imagem do poste" className="h-24 w-full rounded-lg object-cover" />
              </div>
            )}
          </div>

          <div>
            <label className={`mb-1 block text-xs font-bold ${labelStyle}`}>
              Observação (Opcional)
            </label>
            <textarea
              rows={3}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              className={`w-full rounded-xl border p-2 text-xs ${inputStyle}`}
              placeholder="Descreva qualquer detalhe complementar sobre o problema, ponto de risco ou urgência."
            />
          </div>

          <div>
            <label className={`mb-2 block text-xs font-bold ${labelStyle}`}>2. Qual o tipo de defeito elétrico? *</label>
            <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${errosSolicitacao.ocorrencia ? 'rounded-xl border border-red-200 p-2' : ''}`}>
              {Object.entries(OCORRENCIAS_CONFIG).map(([key, c]) => {
                const IsSelected = ocorrencia === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOcorrencia(key as TipoOcorrencia)}
                    className={`rounded-xl border-2 p-3 text-left text-xs font-bold transition-all ${IsSelected ? 'border-blue-900 bg-blue-900 text-white shadow-md' : isDarkMode ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700' : 'border-sky-100 bg-sky-50 text-slate-700 hover:bg-sky-100'}`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            {errosSolicitacao.ocorrencia && <p className="mt-1 text-[10px] font-bold text-red-600">{errosSolicitacao.ocorrencia}</p>}
          </div>
          <div className="flex justify-end pt-2">
            <button type="submit" className={`${buttonHoverClass} rounded-full bg-gradient-to-r from-blue-900 to-sky-700 px-6 py-2 text-xs font-black text-white shadow-md`}>Enviar Solicitação</button>
          </div>
        </form>
      </div>

      <div className={`rounded-2xl border p-6 ${panelStyle}`}>
        <h3 className={`mb-3 flex items-center gap-1.5 text-base font-black ${isDarkMode ? 'text-sky-200' : 'text-blue-900'}`}>📋 Seus Requerimentos de Iluminação</h3>
        {denuncias.length === 0 ? (
          <p className={`py-4 text-center text-xs ${mutedStyle}`}>Você não possui chamados ativos vinculados a este perfil.</p>
        ) : (
          <div className="space-y-2">
            {denuncias.map((item: any) => (
              <div key={item.id} className={`flex items-center justify-between rounded-xl border p-3 text-xs ${isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-sky-100 bg-sky-50'}`}>
                <div>
                  <span className="block font-mono text-[10px] font-bold text-blue-600">#{item.id}</span>
                  <span className={`block font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{item.bairro}</span>
                  <span className={`text-[10px] ${mutedStyle}`}>{item.dataCriacao} - {OCORRENCIAS_CONFIG[item.ocorrencia as TipoOcorrencia]?.label}</span>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">🟡 Triagem</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PainelEmpresaReal({ setTelaAtual, denuncias, setDenuncias, isDarkMode }: { setTelaAtual: React.Dispatch<React.SetStateAction<'home_publica' | 'nova_denuncia' | 'empresa' | 'assistente'>>; denuncias: Denuncia[]; setDenuncias: React.Dispatch<React.SetStateAction<Denuncia[]>>; isDarkMode: boolean; }) {
  const [filtroDistrito, setFiltroDistrito] = useState<'todos' | Distrito>('todos');
  const [filtroBairro, setFiltroBairro] = useState<string>('todos');
  const [pedidoAberto, setPedidoAberto] = useState<Record<string, boolean>>({});

  const bairrosDisponiveis = Array.from(
    new Set(
      denuncias
        .filter((d) => filtroDistrito === 'todos' || d.distrito === filtroDistrito)
        .map((d) => d.bairro)
    )
  );

  const dadosFiltrados = denuncias.filter((d: Denuncia) => {
    const atendeDistrito = filtroDistrito === 'todos' || d.distrito === filtroDistrito;
    const atendeBairro = filtroBairro === 'todos' || d.bairro === filtroBairro;
    return atendeDistrito && atendeBairro;
  });

  const chamadosFinalizadosFiltrados = denuncias.filter((d: Denuncia) => {
    const statusFinalizado = d.status === 'finalizado';
    const atendeDistrito = filtroDistrito === 'todos' || d.distrito === filtroDistrito;
    const atendeBairro = filtroBairro === 'todos' || d.bairro === filtroBairro;
    return statusFinalizado && atendeDistrito && atendeBairro;
  });

  const colunasKanban = [
    {
      key: 'novas',
      titulo: 'Novas Solicitações',
      status: ['analise', 'aberto', 'novo'],
      classe: isDarkMode ? 'border-sky-700 bg-slate-800' : 'border-sky-100 bg-sky-50',
    },
    {
      key: 'andamento',
      titulo: 'Em Andamento',
      status: ['manutencao', 'campo'],
      classe: isDarkMode ? 'border-amber-700 bg-slate-800' : 'border-amber-100 bg-amber-50',
    },
    {
      key: 'finalizadas',
      titulo: 'Finalizadas',
      status: ['finalizado', 'concluido'],
      classe: isDarkMode ? 'border-emerald-700 bg-slate-800' : 'border-emerald-100 bg-emerald-50',
    },
  ] as const;

  const chamadosPorColuna = {
    novas: dadosFiltrados.filter((item) => ['analise', 'aberto', 'novo'].includes(item.status)),
    andamento: dadosFiltrados.filter((item) => ['manutencao', 'campo'].includes(item.status)),
    finalizadas: dadosFiltrados.filter((item) => ['finalizado', 'concluido'].includes(item.status)),
  };

  const atualizarStatus = (id: string, status: StatusProtocolo) => {
    setDenuncias((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const statusOptions: Array<{ value: StatusProtocolo; label: string }> = [
    { value: 'analise', label: 'Em Análise' },
    { value: 'manutencao', label: 'Em Manutenção' },
    { value: 'finalizado', label: 'Finalizado' },
  ];

  const cardHoverClass = isDarkMode
    ? 'transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_14px_28px_rgba(56,189,248,0.14)] hover:border-sky-500'
    : 'transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_14px_28px_rgba(14,116,144,0.12)] hover:border-sky-400';

  return (
    <div className={`mx-auto max-w-5xl rounded-2xl border p-6 ${isDarkMode ? 'border-slate-700 bg-slate-900 shadow-[0_18px_45px_rgba(2,6,23,0.7)]' : 'border-sky-100 bg-white shadow-[0_18px_45px_rgba(14,116,144,0.08)]'}`}>
      <div className="mb-5 flex items-center justify-start gap-3">
        <h3 className={`text-xl font-black ${isDarkMode ? 'text-sky-200' : 'text-blue-900'}`}>Painel de Monitoramento Técnico - Comsercaf Zeladoria</h3>
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-sky-100 bg-sky-50/40 p-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className={`mb-2 text-[10px] font-black uppercase tracking-[0.18em] ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Filtrar por Localidade</p>
          <div className="flex flex-wrap gap-2">
            {(['todos', '1', '2'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setFiltroDistrito(item === 'todos' ? 'todos' : item);
                  setFiltroBairro('todos');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  filtroDistrito === item
                    ? 'bg-blue-900 text-white'
                    : isDarkMode
                      ? 'bg-slate-800 text-slate-200'
                      : 'bg-white text-slate-600'
                }`}
              >
                {item === 'todos' ? 'Todos' : item === '1' ? 'Cabo Frio' : 'Tamoios'}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-[220px]">
          <label className={`mb-1 block text-[10px] font-black uppercase tracking-[0.18em] ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>
            Bairro / Zona
          </label>
          <select
            value={filtroBairro}
            onChange={(e) => setFiltroBairro(e.target.value)}
            className={`w-full rounded-xl border px-3 py-2 text-xs font-bold ${isDarkMode ? 'border-slate-600 bg-slate-800 text-slate-100' : 'border-sky-100 bg-white text-slate-700'}`}
          >
            <option value="todos">Todos os bairros</option>
            {bairrosDisponiveis.map((bairro) => (
              <option key={bairro} value={bairro}>{bairro}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        {colunasKanban.map((coluna) => {
          const itensColuna = chamadosPorColuna[coluna.key as keyof typeof chamadosPorColuna];

          return (
            <div
              key={coluna.key}
              className={`min-h-[420px] rounded-2xl border p-3 ${coluna.classe}`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h4 className={`text-sm font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>
                  {coluna.titulo}
                </h4>
                <span className={`rounded-full px-2 py-1 text-[10px] font-black ${isDarkMode ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-600'}`}>
                  {itensColuna.length}
                </span>
              </div>

              <div className="space-y-3">
                {itensColuna.length === 0 ? (
                  <div className={`rounded-xl border border-dashed p-4 text-center text-[10px] ${isDarkMode ? 'border-slate-600 text-slate-400' : 'border-slate-300 text-slate-500'}`}>
                    Nenhum chamado
                  </div>
                ) : (
                  itensColuna.map((item) => {
                    const statusMeta = getStatusPedido(item.status);
                    const statusTravado = item.status === 'finalizado';
                    const aberto = !!pedidoAberto[item.id];

                    return (
                      <div key={item.id} className={`${cardHoverClass} rounded-2xl border p-3 shadow-sm ${isDarkMode ? 'border-slate-700 bg-slate-900' : 'border-white bg-white'}`}>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-[0.12em] text-blue-600">#{item.id}</span>
                          <span className={`rounded-full px-2 py-1 text-[10px] font-black ${statusMeta.classes}`}>
                            {statusMeta.label}
                          </span>
                        </div>

                        <h5 className={`text-xs font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>
                          {OCORRENCIAS_CONFIG[item.ocorrencia]?.label}
                        </h5>

                        <p className={`mt-2 text-[11px] ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                          📍 {item.bairro} · {item.rua}
                        </p>

                        <p className={`mt-1 text-[10px] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          🕒 {item.dataCriacao}
                        </p>

                        <div className={`mt-3 rounded-xl border p-2 ${isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-sky-100 bg-sky-50'}`}>
                          <p className={`text-[10px] font-black uppercase tracking-[0.12em] ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>
                            Gestão Operacional
                          </p>
                          <p className={`mt-1 text-[11px] ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>
                            {item.referencia}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setPedidoAberto((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                            className="rounded-full bg-gradient-to-r from-blue-900 to-sky-700 px-3 py-1.5 text-[10px] font-black text-white"
                          >
                            {aberto ? 'Fechar' : 'Detalhes'}
                          </button>

                          {!statusTravado && (
                            <select
                              value={item.status}
                              onChange={(e) => atualizarStatus(item.id, e.target.value as StatusProtocolo)}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${isDarkMode ? 'border-slate-600 bg-slate-800 text-slate-100' : 'border-sky-100 bg-sky-50 text-slate-700'}`}
                            >
                              {statusOptions.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
