<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreCoordinatorDecisionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('coordinator');
    }

    public function rules(): array
    {
        return [
            'decision' => ['required', 'in:favorable,requires_changes,unfavorable'],
            'observations' => ['nullable', 'string', 'max:10000'],
        ];
    }
}
