<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateInstitutionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('admin');
    }

    public function rules(): array
    {
        $institution = $this->route('institution');

        return [
            'name' => ['sometimes', 'required', 'string', 'max:180'],
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:60',
                'alpha_dash',
                Rule::unique('institutions', 'code')->ignore($institution?->id),
            ],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
