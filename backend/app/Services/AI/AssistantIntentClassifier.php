<?php

namespace App\Services\AI;

use Illuminate\Support\Str;

class AssistantIntentClassifier
{
    public function classify(string $message): AssistantIntent
    {
        $query = Str::ascii(mb_strtolower(trim($message)));
        $hasDataAction = preg_match(
            '/\b(estado|estatus|muestrame|lista|listar|resume|resumen|describe|descripcion|contenido|objetivos|metodologia|observacion(?:es)?|comentarios?|detalles?|resultado|resultados|puntaje|calificacion(?:es)?|avance|progreso|pendientes?|asignadas?|asignados?|decision|dictamen|tengo|recibi|obtuve|me\s+asignaron|me\s+evaluaron|cual(?:es)?\s+(es|son))\b/',
            $query
        ) === 1;

        if (preg_match('/\b(que\s+(es|significa)|define|definicion|para\s+que\s+sirve|como\s+(funciona|se\s+hace|se\s+realiza|se\s+redacta))\b/', $query)) {
            return AssistantIntent::GENERAL;
        }

        $isAdministrationQuery = preg_match(
            '/\b(cuantos?\s+usuarios|cuantas?\s+instituciones|usuarios\s+(activos|totales)|instituciones\s+(activas|totales)|estadisticas?\s+(de\s+)?(usuarios|instituciones))\b/',
            $query
        ) === 1;

        $categories = [];
        if (preg_match('/\b(propuestas?|postulaciones?)\b/', $query)) {
            $categories[] = 'proposal';
        }
        if (preg_match('/\b(evaluaci(?:on|ones)|revision(?:es)?|observacion(?:es)?|rubricas?|calificacion(?:es)?|puntajes?|veredictos?|retroalimentacion|comentarios?)\b/', $query)) {
            $categories[] = 'evaluation';
        }
        if (preg_match('/\b(proyectos?|tareas?|actividades?|hitos?|evidencias?|membresias?|colaboradores?)\b/', $query)) {
            $categories[] = 'project';
        }

        if ($isAdministrationQuery) {
            return $categories === []
                ? AssistantIntent::ADMINISTRATION
                : AssistantIntent::AMBIGUOUS;
        }

        if (count($categories) !== 1) {
            return AssistantIntent::AMBIGUOUS;
        }

        if (! $hasDataAction) {
            return AssistantIntent::AMBIGUOUS;
        }

        return match ($categories[0]) {
            'proposal' => preg_match('/\b(resume|resumen|describe|descripcion|contenido|objetivos|metodologia)\b/', $query)
                ? AssistantIntent::PROPOSAL_SUMMARY
                : AssistantIntent::PROPOSAL_STATUS,
            'evaluation' => preg_match('/\b(observacion(?:es)?|comentarios?|retroalimentacion|detalles?)\b/', $query)
                ? AssistantIntent::EVALUATION_COMMENTS
                : AssistantIntent::EVALUATION_RESULT,
            'project' => $this->projectIntent($query),
        };
    }

    private function projectIntent(string $query): AssistantIntent
    {
        if (preg_match('/\b(evidencias?|archivos?|entregas?)\b/', $query)) {
            return AssistantIntent::PROJECT_EVIDENCE;
        }

        if (preg_match('/\b(tareas?|actividades?|pendientes?|asignadas?|asignados?)\b/', $query)) {
            return AssistantIntent::PROJECT_TASKS;
        }

        if (preg_match('/\b(hitos?|avance|progreso|cronograma)\b/', $query)) {
            return AssistantIntent::PROJECT_MILESTONES;
        }

        return AssistantIntent::PROJECT_OVERVIEW;
    }
}
