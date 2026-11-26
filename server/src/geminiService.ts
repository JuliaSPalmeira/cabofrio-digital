import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY || "";
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

const telemetry = {
  requests: 0,
  fallbacks: 0,
  estimatedInputTokens: 0,
  estimatedOutputTokens: 0,
  lastRequestAt: null as string | null,
};

export function getGeminiTelemetry() {
  const inputCostPerMillionTokens = 0.075;
  const outputCostPerMillionTokens = 0.3;
  const estimatedCostUsd =
    (telemetry.estimatedInputTokens * inputCostPerMillionTokens +
      telemetry.estimatedOutputTokens * outputCostPerMillionTokens) /
    1_000_000;

  return {
    ...telemetry,
    mode: ai ? "gemini" : "fallback",
    estimatedCostUsd,
    availabilityPercent:
      telemetry.requests === 0
        ? 100
        : ((telemetry.requests - telemetry.fallbacks) / telemetry.requests) * 100,
  };
}

export async function respondeCidade(
  perguntaDoUsuario: string,
): Promise<string> {
  telemetry.requests += 1;
  telemetry.estimatedInputTokens += Math.ceil(perguntaDoUsuario.length / 4);
  telemetry.lastRequestAt = new Date().toISOString();

  if (!ai) {
    telemetry.fallbacks += 1;
    console.warn(
      "Gemini sem chave de API configurada no arquivo .env. Retornando resposta simulada.",
    );
    const respostaFallback =
      "Olá! O assistente de Cabo Frio está em modo de demonstração. Os serviços municipais de zeladoria estão disponíveis.";
    telemetry.estimatedOutputTokens += Math.ceil(respostaFallback.length / 4);
    return respostaFallback;
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents: perguntaDoUsuario,
      config: {
        systemInstruction: `
          Você é a "Conchirha", a assistente virtual oficial e mascote do Portal Cabo Frio Digital.
          Sua função principal é acolher e ajudar o cidadão de Cabo Frio com empatia, cordialidade e precisão.
          Você deve responder de forma natural, amigável e útil, sempre mantendo o foco em serviços municipais,
          manutenção urbana, turismo e utilidade pública da cidade de Cabo Frio/RJ.
        `,
        temperature: 0.3,
      },
    });

    const resposta = response.text || "Não consegui processar a resposta.";
    telemetry.estimatedOutputTokens += Math.ceil(resposta.length / 4);
    return resposta;
  } catch (error: unknown) {
    telemetry.fallbacks += 1;
    console.error("Erro na API do Gemini:", error);
    const respostaFallback =
      "Desculpe, tive um problema temporário ao conectar aos sistemas centrais. Tente novamente em instantes.";
    telemetry.estimatedOutputTokens += Math.ceil(respostaFallback.length / 4);
    return respostaFallback;
  }
}

export async function geraMemorandoTecnicoChamado(contextoChamado: string): Promise<string> {
  const prompt = `Gere um memorando técnico interno da equipe de iluminação pública de Cabo Frio, em linguagem objetiva e formal, usando os dados abaixo. Não invente inspeções, datas, equipes ou serviços que não foram informados. Inclua protocolo, defeito, endereço, análise técnica e encaminhamento somente quando constarem na base fornecida.\n\n${contextoChamado}`;
  const fallback = `MEMORANDO TÉCNICO INTERNO\n\n${contextoChamado}\n\nParecer: registrar e encaminhar conforme as informações técnicas fornecidas pela equipe.`;
  return generateTrackedText(prompt, fallback, 'Você redige memorandos internos objetivos para auditoria operacional municipal.');
}

export async function traduzParecerParaCidadao(parecerTecnico: string): Promise<string> {
  const prompt = `Resuma o parecer técnico a seguir em uma mensagem curta, clara, gentil e sem termos burocráticos para o cidadão entender o status real do seu chamado.\n\nParecer técnico:\n${parecerTecnico}`;
  const fallback = 'Sua solicitação foi concluída pela equipe. Obrigado por ajudar a cuidar da cidade!';
  return generateTrackedText(prompt, fallback, 'Você traduz pareceres técnicos municipais em mensagens curtas, claras e acolhedoras para cidadãos. Não prometa serviços ou resultados além do que o parecer informa.');
}

async function generateTrackedText(prompt: string, fallback: string, systemInstruction: string): Promise<string> {
  telemetry.requests += 1;
  telemetry.estimatedInputTokens += Math.ceil(prompt.length / 4);
  telemetry.lastRequestAt = new Date().toISOString();

  if (!ai) {
    telemetry.fallbacks += 1;
    telemetry.estimatedOutputTokens += Math.ceil(fallback.length / 4);
    return fallback;
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents: prompt,
      config: { systemInstruction, temperature: 0.2 },
    });
    const text = response.text?.trim();
    if (!text) throw new Error('O Gemini retornou um texto vazio.');
    telemetry.estimatedOutputTokens += Math.ceil(text.length / 4);
    return text;
  } catch (error: unknown) {
    telemetry.fallbacks += 1;
    console.error('Erro ao gerar documento ou resumo de chamado com Gemini:', error);
    telemetry.estimatedOutputTokens += Math.ceil(fallback.length / 4);
    return fallback;
  }
}
