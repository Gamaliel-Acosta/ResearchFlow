<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SubmitEvaluationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('evaluator');
    }

    public function rules(): array
    {
        return [
            'verdict' => ['required', 'in:favorable,requires_changes,unfavorable'],
            'verdict_justification' => ['nullable', 'string', 'max:5000'],
            'general_comments' => ['nullable', 'string', 'max:10000'],
        ];
    }
}
