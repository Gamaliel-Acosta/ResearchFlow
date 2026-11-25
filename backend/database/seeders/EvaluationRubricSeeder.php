<?php

namespace Database\Seeders;

use App\Models\EvaluationCriterion;
use App\Models\EvaluationRubric;
use Illuminate\Database\Seeder;

class EvaluationRubricSeeder extends Seeder
{
    public function run(): void
    {
        $rubric = EvaluationRubric::query()->firstOrCreate(
            ['name' => 'Rúbrica de evaluación de propuestas de investigación', 'version' => '1.0'],
            [
                'description' => 'Rúbrica institucional fija para la evaluación de propuestas de investigación.',
                'maximum_score' => 100,
                'is_active' => true,
            ]
        );

        $levels = [
            ['score' => 0, 'label' => 'No presentado', 'description' => 'No existe información suficiente para evaluar el criterio.'],
            ['score' => 1, 'label' => 'Deficiente', 'description' => 'Presenta problemas importantes y no satisface los requisitos básicos.'],
            ['score' => 2, 'label' => 'Parcial', 'description' => 'Cumple algunos requisitos, pero necesita mejoras relevantes.'],
            ['score' => 3, 'label' => 'Satisfactorio', 'description' => 'Cumple los requisitos establecidos con observaciones menores.'],
            ['score' => 4, 'label' => 'Excelente', 'description' => 'Cumple plenamente los requisitos y presenta una fundamentación sólida.'],
        ];

        $criteria = [
            [
                'position' => 1,
                'name' => 'Planteamiento y justificación del problema',
                'weight' => 20,
                'description' => 'Evalúa si la propuesta identifica claramente un problema de investigación, explica su importancia y demuestra por qué merece ser estudiado.',
                'aspects' => [
                    'Claridad y delimitación del problema.',
                    'Contextualización del problema.',
                    'Evidencia que respalde su existencia.',
                    'Justificación académica, científica o social.',
                    'Pertinencia de la investigación.',
                ],
            ],
            [
                'position' => 2,
                'name' => 'Objetivos y alcance de la investigación',
                'weight' => 15,
                'description' => 'Evalúa si los objetivos expresan con claridad lo que se pretende conseguir y si corresponden con el problema planteado.',
                'aspects' => [
                    'Claridad del objetivo general.',
                    'Coherencia de los objetivos específicos.',
                    'Correspondencia entre objetivos y problema.',
                    'Delimitación del alcance.',
                    'Posibilidad de comprobar los resultados.',
                ],
            ],
            [
                'position' => 3,
                'name' => 'Fundamentación teórica y antecedentes',
                'weight' => 15,
                'description' => 'Evalúa la calidad de las fuentes consultadas y la manera en que se utilizan para sustentar la investigación.',
                'aspects' => [
                    'Pertinencia de las fuentes bibliográficas.',
                    'Actualidad de las referencias cuando el tema lo requiera.',
                    'Uso de investigaciones y trabajos relacionados.',
                    'Comprensión de los conceptos principales.',
                    'Relación entre los antecedentes y el problema investigado.',
                ],
            ],
            [
                'position' => 4,
                'name' => 'Diseño metodológico',
                'weight' => 25,
                'description' => 'Evalúa si el procedimiento propuesto permite responder al problema y alcanzar los objetivos.',
                'aspects' => [
                    'Coherencia del enfoque de investigación.',
                    'Justificación del tipo y diseño de investigación.',
                    'Descripción de métodos y procedimientos.',
                    'Selección de técnicas e instrumentos.',
                    'Correspondencia entre metodología, objetivos y resultados esperados.',
                ],
            ],
            [
                'position' => 5,
                'name' => 'Viabilidad y planificación',
                'weight' => 15,
                'description' => 'Evalúa si la investigación puede realizarse con los recursos y el tiempo disponibles.',
                'aspects' => [
                    'Cronograma de actividades.',
                    'Disponibilidad de recursos humanos y materiales.',
                    'Acceso a información, participantes o infraestructura.',
                    'Identificación de riesgos y limitaciones.',
                    'Correspondencia entre actividades y tiempo estimado.',
                ],
            ],
            [
                'position' => 6,
                'name' => 'Impacto, ética y responsabilidad',
                'weight' => 10,
                'description' => 'Evalúa las posibles aportaciones de la investigación y el cumplimiento de principios éticos.',
                'aspects' => [
                    'Contribución académica, tecnológica o social.',
                    'Beneficiarios potenciales.',
                    'Consideraciones éticas aplicables.',
                    'Protección de datos y privacidad, cuando corresponda.',
                    'Identificación de posibles consecuencias negativas.',
                ],
            ],
        ];

        foreach ($criteria as $criterion) {
            EvaluationCriterion::query()->firstOrCreate(
                [
                    'rubric_id' => $rubric->id,
                    'position' => $criterion['position'],
                ],
                [
                    'name' => $criterion['name'],
                    'description' => $criterion['description'],
                    'weight' => $criterion['weight'],
                    'descriptors' => [
                        'aspects' => $criterion['aspects'],
                        'levels' => $levels,
                    ],
                ]
            );
        }
    }
}
