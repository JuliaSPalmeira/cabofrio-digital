import { Bot, Send, Sparkles, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { API_BASE } from '../api';

interface Message {
  id: number;
  author: 'assistant' | 'user';
  text: string;
}

export default function ChatIA() {
  const [messages, setMessages] = useState<Message[]>([{ id: 0, author: 'assistant', text: 'Olá! Posso ajudar com serviços municipais, iluminação pública, turismo e utilidade pública de Cabo Frio. Como posso ajudar?' }]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || loading) return;
    setQuestion('');
    setError('');
    setMessages((current) => [...current, { id: Date.now(), author: 'user', text }]);
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/assistente`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pergunta: text }),
      });
      const data = (await response.json()) as { resposta?: string; error?: string };
      if (!response.ok) throw new Error(data.error || 'Não foi possível obter uma resposta.');
      setMessages((current) => [...current, { id: Date.now() + 1, author: 'assistant', text: data.resposta || 'Não foi possível gerar uma resposta agora.' }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifique se o servidor central está disponível.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="chat-card">
      <header className="chat-heading"><span className="chat-avatar"><Bot size={23} /></span><div><h2>Assistente Virtual</h2><p><span className="online-dot" /> Conchirha · serviços municipais</p></div><Sparkles className="chat-sparkle" /></header>
      <div className="chat-messages" aria-live="polite">
        {messages.map((message) => <div className={`chat-message ${message.author}`} key={message.id}>{message.author === 'assistant' ? <Bot size={17} /> : <User size={17} />}<p>{message.text}</p></div>)}
        {loading && <div className="chat-status" role="status">A assistente está preparando uma resposta...</div>}
        {error && <div className="inline-error" role="alert">{error}</div>}
      </div>
      <form className="chat-form" onSubmit={(event) => void send(event)}><textarea rows={2} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Pergunte sobre a cidade..." aria-label="Sua pergunta" disabled={loading} /><button className="button button-primary" type="submit" disabled={loading || !question.trim()}><Send size={17} /> Enviar</button></form>
      <p className="chat-disclaimer">As respostas podem usar o serviço Gemini ou o modo demonstrativo de contingência.</p>
    </section>
  );
}
