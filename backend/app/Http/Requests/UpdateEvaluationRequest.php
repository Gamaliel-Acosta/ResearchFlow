<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateEvaluationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('evaluator');
    }

    public function rules(): array
    {
        return [
            'responses' => ['sometimes', 'array', 'max:6'],
            'responses.*.criterion_id' => ['required', 'uuid', 'distinct', 'exists:evaluation_criteria,id'],
            'responses.*.score' => ['required', 'integer', 'between:0,4'],
            'responses.*.observations' => ['nullable', 'string', 'max:5000'],
            'verdict' => ['sometimes', 'nullable', 'in:favorable,requires_changes,unfavorable'],
            'verdict_justification' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'general_comments' => ['sometimes', 'nullable', 'string', 'max:10000'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                foreach ((array) $this->input('responses', []) as $index => $response) {
                    if (
                        isset($response['score'])
                        && (int) $response['score'] <= 2
                        && trim((string) ($response['observations'] ?? '')) === ''
                    ) {
                        $validator->errors()->add(
                            "responses.{$index}.observations",
                            'Las puntuaciones de 0, 1 o 2 requieren observaciones.'
                        );
                    }
                }
            },
        ];
    }
}
