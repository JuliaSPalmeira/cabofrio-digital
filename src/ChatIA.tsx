import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Bot, Loader2, Send, Sparkles, User } from 'lucide-react';

type Papel = 'usuario' | 'assistente';

interface Mensagem {
  id: string;
  papel: Papel;
  texto: string;
  horario: string;
}

function mensagemBoasVindas(): Mensagem {
  return {
    id: 'boas-vindas',
    papel: 'assistente',
    texto: 'Olá! Sou a assistente virtual do Portal Cabo Frio Digital. Posso ajudar com serviços municipais, iluminação pública, turismo e utilidade pública. Como posso te atender?',
    horario: formatarHorario(new Date()),
  };
}

function formatarHorario(data: Date) {
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function criarMensagem(papel: Papel, texto: string): Mensagem {
  return {
    id: `${papel}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    papel,
    texto,
    horario: formatarHorario(new Date()),
  };
}

export default function ChatIA() {
  const [mensagens, setMensagens] = useState<Mensagem[]>(() => [mensagemBoasVindas()]);
  const [pergunta, setPergunta] = useState('');
  const [carregando, setCarregando] = useState(false);
  const fimDasMensagensRef = useRef<HTMLDivElement | null>(null);
  const campoRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    fimDasMensagensRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [mensagens, carregando]);

  const enviarPergunta = async () => {
    const texto = pergunta.trim();
    if (!texto || carregando) return;

    setPergunta('');
    setMensagens((atual) => [...atual, criarMensagem('usuario', texto)]);
    setCarregando(true);

    try {
      const respostaHttp = await fetch('http://localhost:3001/api/assistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pergunta: texto }),
      });

      const dados = await respostaHttp.json().catch(() => ({}));

      if (!respostaHttp.ok) {
        throw new Error(typeof dados.error === 'string' ? dados.error : 'Não foi possível obter a resposta.');
      }

      const resposta =
        typeof dados.resposta === 'string' && dados.resposta.trim()
          ? dados.resposta.trim()
          : 'Desculpe, não consegui processar sua resposta no momento.';

      setMensagens((atual) => [...atual, criarMensagem('assistente', resposta)]);
    } catch {
      setMensagens((atual) => [
        ...atual,
        criarMensagem(
          'assistente',
          'Não consegui falar com o assistente agora. Verifique se o servidor está ligado e tente novamente.',
        ),
      ]);
    } finally {
      setCarregando(false);
      campoRef.current?.focus();
    }
  };

  const aoEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    void enviarPergunta();
  };

  const aoTeclar = (evento: KeyboardEvent<HTMLTextAreaElement>) => {
    if (evento.key === 'Enter' && !evento.shiftKey) {
      evento.preventDefault();
      void enviarPergunta();
    }
  };

  return (
    <section className="mx-auto flex h-[min(720px,calc(100vh-8rem))] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-sky-100 bg-white shadow-[0_24px_60px_rgba(14,116,144,0.16)]">
      <header className="relative overflow-hidden bg-gradient-to-r from-blue-950 via-sky-800 to-cyan-600 px-5 py-4 text-white">
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-16 h-24 w-24 rounded-full bg-cyan-200/20 blur-2xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-2 ring-white/30 shadow-lg">
            <Bot size={24} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-black tracking-tight">Assistente Cabo Frio</h2>
              <Sparkles size={14} className="shrink-0 text-amber-300" />
            </div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-100">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              Online · serviços municipais
            </p>
          </div>
        </div>
      </header>

      <div
        className="relative flex-1 overflow-y-auto px-4 py-5"
        style={{
          backgroundColor: '#ece5dd',
          backgroundImage:
            'radial-gradient(rgba(14,116,144,0.06) 1px, transparent 1px), linear-gradient(180deg, #dbeafe 0%, #ece5dd 38%, #e7f0ea 100%)',
          backgroundSize: '18px 18px, 100% 100%',
        }}
        aria-live="polite"
      >
        <div className="space-y-3">
          {mensagens.map((mensagem) => {
            const ehUsuario = mensagem.papel === 'usuario';

            return (
              <div
                key={mensagem.id}
                className={`flex items-end gap-2 ${ehUsuario ? 'justify-end' : 'justify-start'}`}
              >
                {!ehUsuario && (
                  <div className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-900 to-sky-600 text-white shadow-md">
                    <Bot size={15} />
                  </div>
                )}

                <div
                  className={`relative max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-md ${
                    ehUsuario
                      ? 'rounded-br-sm bg-[#dcf8c6] text-slate-800'
                      : 'rounded-bl-sm bg-white text-slate-800'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{mensagem.texto}</p>
                  <span className={`mt-1 block text-right text-[10px] font-semibold ${ehUsuario ? 'text-emerald-800/70' : 'text-slate-400'}`}>
                    {mensagem.horario}
                  </span>
                </div>

                {ehUsuario && (
                  <div className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md">
                    <User size={15} />
                  </div>
                )}
              </div>
            );
          })}

          {carregando && (
            <div className="flex items-end gap-2">
              <div className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-900 to-sky-600 text-white shadow-md">
                <Bot size={15} />
              </div>
              <div className="rounded-2xl rounded-bl-sm bg-white px-4 py-3 shadow-md" role="status" aria-label="Assistente pensando">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                  <Loader2 size={16} className="animate-spin text-sky-700" />
                  <span>A IA está pensando</span>
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-500 [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-amber-400" />
                  </span>
                </div>
              </div>
            </div>
          )}

          <div ref={fimDasMensagensRef} />
        </div>
      </div>

      <form
        onSubmit={aoEnviar}
        className="border-t border-sky-100 bg-white/95 px-3 py-3 backdrop-blur-sm"
      >
        <div className="flex items-end gap-2 rounded-2xl border border-sky-100 bg-sky-50/80 p-2 shadow-inner">
          <label htmlFor="pergunta-assistente" className="sr-only">
            Escreva sua pergunta
          </label>
          <textarea
            id="pergunta-assistente"
            ref={campoRef}
            rows={1}
            value={pergunta}
            onChange={(evento) => setPergunta(evento.target.value)}
            onKeyDown={aoTeclar}
            disabled={carregando}
            placeholder={carregando ? 'Aguarde a resposta da assistente...' : 'Digite sua pergunta sobre Cabo Frio...'}
            className="max-h-28 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-70"
          />
          <button
            type="submit"
            disabled={carregando || !pergunta.trim()}
            aria-label="Enviar pergunta"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-blue-900 to-sky-600 text-white shadow-[0_8px_18px_rgba(14,116,144,0.28)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(14,116,144,0.35)] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {carregando ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </div>
        <p className="mt-2 px-1 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Enter para enviar · Shift + Enter para nova linha
        </p>
      </form>
    </section>
  );
}
