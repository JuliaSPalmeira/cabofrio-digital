export const SECRETARIAS_CONFIG = {
  iluminacao: {
    label: 'Iluminação Pública',
    shortLabel: 'Iluminação',
    occurrences: [
      { value: 'apagada', label: 'Lâmpada apagada à noite' },
      { value: 'piscando', label: 'Lâmpada piscando' },
      { value: 'acesa_dia', label: 'Lâmpada acesa durante o dia' },
      { value: 'cabo_partido', label: 'Fio ou cabo partido' },
      { value: 'praca', label: 'Manutenção em praça pública' },
      { value: 'led_defeito', label: 'Luminária de LED apagada' },
    ],
  },
  mobilidade: {
    label: 'Mobilidade Urbana',
    shortLabel: 'Mobilidade',
    occurrences: [
      { value: 'semaforo_defeito', label: 'Semáforo apagado, piscando ou com defeito' },
      { value: 'placa_transito', label: 'Placa de trânsito danificada, torta ou sem visibilidade' },
      { value: 'placa_rua', label: 'Placa com o nome da rua apagada ou faltando' },
      { value: 'sinalizacao_asfalto', label: 'Sinalização horizontal apagada (faixa de pedestre/linhas)' },
      { value: 'ponto_onibus', label: 'Abrigo de ponto de ônibus quebrado ou sem cobertura' },
      { value: 'veiculo_abandonado', label: 'Veículo abandonado / carro velho na via' },
      { value: 'vaga_especial_irregular', label: 'Estacionamento irregular em vaga de Idoso ou PCD' },
      { value: 'obstrucao_calcada', label: 'Rampa de acessibilidade ou calçada obstruída' },
      { value: 'transporte_irregular', label: 'Transporte clandestino ou problemas em linhas de ônibus' },
    ],
  },
  zeladoria: {
    label: 'Zeladoria Urbana e Praias',
    shortLabel: 'Zeladoria e Praias',
    occurrences: [
      { value: 'buraco_asfalto', label: 'Buraco na rua / Asfalto danificado' },
      { value: 'calcada_danificada', label: 'Calçada pública quebrada ou destruída' },
      { value: 'bueiro_entupido', label: 'Bueiro ou ralo entupido' },
      { value: 'bueiro_sem_tampa', label: 'Bueiro sem tampa ou quebrado (risco de queda)' },
      { value: 'acumulo_entulho', label: 'Acúmulo de entulho ou lixo na calçada / areia da praia' },
      { value: 'lixeira_danificada', label: 'Falta de lixeira ou lixeira pública quebrada' },
      { value: 'falta_capina', label: 'Mato alto / Falta de capina em área pública' },
      { value: 'poda_arvore', label: 'Poda de árvore ou remoção de galhos caídos' },
      { value: 'praca_danificada', label: 'Banco ou brinquedo de praça quebrado' },
    ],
  },
} as const;

export type Secretaria = keyof typeof SECRETARIAS_CONFIG;
export type TicketOccurrence = (typeof SECRETARIAS_CONFIG)[Secretaria]['occurrences'][number]['value'];

export const secretarias: Secretaria[] = ['iluminacao', 'mobilidade', 'zeladoria'];

export function getOccurrenceLabel(occurrence: string): string {
  for (const secretaria of Object.values(SECRETARIAS_CONFIG)) {
    const match = secretaria.occurrences.find((item) => item.value === occurrence);
    if (match) return match.label;
  }
  return occurrence;
}
