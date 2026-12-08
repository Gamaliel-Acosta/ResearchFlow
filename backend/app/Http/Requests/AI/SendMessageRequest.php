<?php

namespace App\Http\Requests\AI;

use Illuminate\Foundation\Http\FormRequest;

class SendMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->active === true;
    }

    public function rules(): array
    {
        return [
            'conversation_id' => ['nullable', 'uuid'],
            'message' => [
                'required',
                'string',
                'min:1',
                'not_regex:/^\s*$/',
                'max:'.(int) config('ai.max_message_chars', 4000),
            ],
        ];
    }
}
