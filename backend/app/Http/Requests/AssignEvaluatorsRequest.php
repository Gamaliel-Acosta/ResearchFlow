<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignEvaluatorsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('coordinator');
    }

    public function rules(): array
    {
        return [
            'evaluator_ids' => ['required', 'array', 'min:1', 'max:20'],
            'evaluator_ids.*' => [
                'required',
                'uuid',
                'distinct',
                Rule::exists('users', 'id'),
            ],
        ];
    }
}
