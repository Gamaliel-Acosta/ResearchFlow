<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\EvaluationRubricResource;
use App\Models\EvaluationRubric;
use Illuminate\Http\JsonResponse;

class EvaluationRubricController extends Controller
{
    public function active(): JsonResponse
    {
        $rubric = EvaluationRubric::query()
            ->where('is_active', true)
            ->with('criteria')
            ->orderByDesc('created_at')
            ->firstOrFail();

        return (new EvaluationRubricResource($rubric))
            ->response();
    }
}
