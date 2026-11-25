export type EvaluationVerdict = 'favorable' | 'requires_changes' | 'unfavorable';

export type CoordinatorDecisionVerdict = 'favorable' | 'requires_changes' | 'unfavorable';

export interface EvaluationCriterionDescriptor {
  score: number;
  label: string;
  description: string;
}

export interface EvaluationCriterion {
  id: string;
  name: string;
  weight: number | string; // e.g. "20.00" o 20
  position: number;
  description: string;
  descriptors?: {
    aspects?: string[];
    levels?: EvaluationCriterionDescriptor[];
  };
}

export interface EvaluationRubric {
  id: string;
  name: string;
  version: string;
  maximum_score: string | number;
  criteria: EvaluationCriterion[];
}

export interface EvaluationCriterionResponse {
  criterion_id: string;
  score: number; // 0 a 4
  observations?: string | null; // Obligatoria si score <= 2
  criterion?: {
    name?: string;
    weight?: number | string;
    position?: number;
  };
}

export interface EvaluationAssignment {
  id: string;
  proposal_id?: string;
  revision_id?: string;
  evaluator_id?: string;
  evaluator_name?: string;
  status: 'assigned' | 'completed' | 'cancelled';
  assigned_at?: string;
  completed_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  proposal?: {
    id: string;
    code?: string;
    title?: string;
    description?: string;
    category?: string;
    owner?: {
      id: string;
      name: string;
      email: string;
    };
  };
  revision?: {
    id: string;
    proposal_id: string;
    revision_number?: number;
    title?: string;
    description?: string | null;
    category?: string | null;
    status: string;
    submitted_at?: string | null;
    documents?: {
      id?: string;
      name: string;
      url?: string;
      size?: string;
    }[];
  };
}

export interface Evaluation {
  id: string;
  assignment_id: string;
  rubric_id: string;
  evaluator_id?: string;
  status: 'draft' | 'submitted';
  calculated_score?: number | string | null;
  suggested_verdict?: EvaluationVerdict | null;
  verdict?: EvaluationVerdict | null;
  verdict_justification?: string | null;
  general_comments?: string | null;
  submitted_at?: string | null;
  created_at?: string;
  updated_at?: string;
  responses: EvaluationCriterionResponse[];
  evaluator?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface EvaluationDraftPayload {
  responses: EvaluationCriterionResponse[];
  verdict?: EvaluationVerdict | null;
  verdict_justification?: string | null;
  general_comments?: string | null;
}

export interface EvaluationSubmitPayload {
  responses?: EvaluationCriterionResponse[];
  verdict: EvaluationVerdict;
  verdict_justification?: string | null;
  general_comments?: string | null;
}

export interface CoordinatorDecision {
  id: string;
  proposal_id?: string;
  revision_id?: string;
  coordinator_id?: string;
  coordinator_name?: string;
  decision: CoordinatorDecisionVerdict;
  observations: string;
  decision_number?: number;
  decided_at?: string;
  created_at?: string;
}

export interface CoordinatorDecisionPayload {
  decision: CoordinatorDecisionVerdict;
  observations: string;
}

export interface PublishedEvaluationSummary {
  id?: string;
  assignment_id?: string;
  status?: string;
  calculated_score?: number | string;
  suggested_verdict?: EvaluationVerdict;
  verdict: EvaluationVerdict;
  verdict_justification?: string | null;
  general_comments?: string | null;
  submitted_at?: string;
  responses?: {
    criterion_id?: string;
    criterion?: {
      name?: string;
      weight?: number | string;
      position?: number;
    };
    criterion_name?: string;
    score: number;
    observations?: string | null;
  }[];
}

export interface PublishedFeedback {
  proposal_id: string;
  revision_id: string;
  decision?: CoordinatorDecision;
  coordinator_decision?: CoordinatorDecision;
  evaluations: PublishedEvaluationSummary[];
  published_at?: string;
}

/**
 * Escala fija institucional de cinco niveles (0 a 4)
 */
export const RUBRIC_LEVEL_DESCRIPTORS: EvaluationCriterionDescriptor[] = [
  {
    score: 0,
    label: 'No presentado',
    description: 'No existe información suficiente para evaluar el criterio.',
  },
  {
    score: 1,
    label: 'Deficiente',
    description: 'Presenta problemas importantes y no satisface los requisitos básicos.',
  },
  {
    score: 2,
    label: 'Parcial',
    description: 'Cumple algunos requisitos, pero necesita mejoras relevantes.',
  },
  {
    score: 3,
    label: 'Satisfactorio',
    description: 'Cumple los requisitos establecidos con observaciones menores.',
  },
  {
    score: 4,
    label: 'Excelente',
    description: 'Cumple plenamente los requisitos y presenta una fundamentación sólida.',
  },
];

/**
 * Rúbrica institucional fija Versión 1.0
 */
export const INSTITUTIONAL_RUBRIC_V1: EvaluationRubric = {
  id: 'rubric-v1.0-official',
  name: 'Rúbrica de evaluación de propuestas de investigación',
  version: '1.0',
  maximum_score: '100.00',
  criteria: [
    {
      id: 'crit-1',
      name: 'Planteamiento y justificación del problema',
      weight: '20.00',
      position: 1,
      description:
        'Evalúa si la propuesta identifica claramente un problema de investigación, explica su importancia y demuestra por qué merece ser estudiado.',
      descriptors: {
        aspects: [
          'Claridad y delimitación del problema.',
          'Contextualización del problema.',
          'Evidencia que respalde su existencia.',
          'Justificación académica, científica o social.',
          'Pertinencia de la investigación.',
        ],
        levels: RUBRIC_LEVEL_DESCRIPTORS,
      },
    },
    {
      id: 'crit-2',
      name: 'Objetivos y alcance de la investigación',
      weight: '15.00',
      position: 2,
      description:
        'Evalúa si los objetivos expresan con claridad lo que se pretende conseguir y si corresponden con el problema planteado.',
      descriptors: {
        aspects: [
          'Claridad del objetivo general.',
          'Coherencia de los objetivos específicos.',
          'Correspondencia entre objetivos y problema.',
          'Delimitación del alcance.',
          'Posibilidad de comprobar los resultados.',
        ],
        levels: RUBRIC_LEVEL_DESCRIPTORS,
      },
    },
    {
      id: 'crit-3',
      name: 'Fundamentación teórica y antecedentes',
      weight: '15.00',
      position: 3,
      description:
        'Evalúa la calidad de las fuentes consultadas y la manera en que se utilizan para sustentar la investigación.',
      descriptors: {
        aspects: [
          'Pertinencia de las fuentes bibliográficas.',
          'Actualidad de las referencias cuando el tema lo requiera.',
          'Uso de investigaciones y trabajos relacionados.',
          'Comprensión de los conceptos principales.',
          'Relación entre los antecedentes y el problema investigado.',
        ],
        levels: RUBRIC_LEVEL_DESCRIPTORS,
      },
    },
    {
      id: 'crit-4',
      name: 'Diseño metodológico',
      weight: '25.00',
      position: 4,
      description:
        'Evalúa si el procedimiento propuesto permite responder al problema y alcanzar los objetivos.',
      descriptors: {
        aspects: [
          'Coherencia del enfoque de investigación.',
          'Justificación del tipo y diseño de investigación.',
          'Descripción de métodos y procedimientos.',
          'Selección de técnicas e instrumentos.',
          'Correspondencia entre metodología, objetivos y resultados esperados.',
        ],
        levels: RUBRIC_LEVEL_DESCRIPTORS,
      },
    },
    {
      id: 'crit-5',
      name: 'Viabilidad y planificación',
      weight: '15.00',
      position: 5,
      description:
        'Evalúa si la investigación puede realizarse con los recursos y el tiempo disponibles.',
      descriptors: {
        aspects: [
          'Cronograma de actividades.',
          'Disponibilidad de recursos humanos y materiales.',
          'Acceso a información, participantes o infraestructura.',
          'Identificación de riesgos y limitaciones.',
          'Correspondencia entre actividades y tiempo estimado.',
        ],
        levels: RUBRIC_LEVEL_DESCRIPTORS,
      },
    },
    {
      id: 'crit-6',
      name: 'Impacto, ética y responsabilidad',
      weight: '10.00',
      position: 6,
      description:
        'Evalúa las posibles aportaciones de la investigación y el cumplimiento de principios éticos.',
      descriptors: {
        aspects: [
          'Contribución académica, tecnológica o social.',
          'Beneficiarios potenciales.',
          'Consideraciones éticas aplicables.',
          'Protección de datos y privacidad, cuando corresponda.',
          'Identificación de posibles consecuencias negativas.',
        ],
        levels: RUBRIC_LEVEL_DESCRIPTORS,
      },
    },
  ],
};

/**
 * Fórmula institucional: P_i = (S_i / 4) * W_i
 */
export function calculateCriterionScore(score: number, weight: number | string): number {
  const numericWeight = typeof weight === 'string' ? parseFloat(weight) : weight;
  return (score / 4) * numericWeight;
}

/**
 * Calificación final ponderada: C = sum(P_i), máximo 100 puntos.
 */
export function calculateRubricTotal(
  responses: { criterion_id: string; score: number }[],
  criteria: EvaluationCriterion[],
): number {
  let total = 0;
  for (const resp of responses) {
    const crit = criteria.find((c) => c.id === resp.criterion_id);
    if (crit) {
      total += calculateCriterionScore(resp.score, crit.weight);
    }
  }
  return Math.min(100, Math.round(total * 100) / 100);
}

/**
 * Veredicto sugerido por sistema:
 * - 85 a 100 puntos: favorable
 * - 70 a 84.99 puntos: requires_changes
 * - 0 a 69.99 puntos: unfavorable
 */
export function getSuggestedVerdict(totalScore: number): EvaluationVerdict {
  if (totalScore >= 85) return 'favorable';
  if (totalScore >= 70) return 'requires_changes';
  return 'unfavorable';
}
