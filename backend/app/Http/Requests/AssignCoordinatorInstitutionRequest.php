<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignCoordinatorInstitutionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('admin');
    }

    public function rules(): array
    {
        return [
            'coordinator_id' => [
                'required',
                'uuid',
                Rule::exists('users', 'id'),
            ],
        ];
    }
}
