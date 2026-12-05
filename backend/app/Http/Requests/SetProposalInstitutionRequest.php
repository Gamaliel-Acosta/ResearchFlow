<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SetProposalInstitutionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true
            && $this->user()->hasRole('admin');
    }

    public function rules(): array
    {
        return [
            'institution_id' => [
                'required',
                'uuid',
                Rule::exists('institutions', 'id')->where('is_active', true),
            ],
        ];
    }
}
