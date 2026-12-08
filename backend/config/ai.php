<?php

return [
    'enabled' => (bool) env('AI_ENABLED', false),
    'provider' => env('AI_PROVIDER', 'deepseek'),
    'timeout' => (int) env('AI_TIMEOUT', 30),
    'max_output_tokens' => (int) env('AI_MAX_OUTPUT_TOKENS', 1500),
    'max_message_chars' => (int) env('AI_MAX_MESSAGE_CHARS', 4000),
    'history_messages' => (int) env('AI_HISTORY_MESSAGES', 20),
    'rate_limit_per_minute' => (int) env('AI_RATE_LIMIT_PER_MINUTE', 10),
    'global_rate_limit_per_minute' => (int) env('AI_GLOBAL_RATE_LIMIT_PER_MINUTE', 60),
    'global_max_concurrent_requests' => (int) env('AI_GLOBAL_MAX_CONCURRENT_REQUESTS', 10),
    'temperature' => env('AI_TEMPERATURE') !== null
        ? (float) env('AI_TEMPERATURE')
        : null,
    'openai' => [
        'api_key' => env('OPENAI_API_KEY'),
        'model' => env('OPENAI_MODEL'),
        'supports_temperature' => (bool) env('OPENAI_SUPPORTS_TEMPERATURE', false),
        'token_limit_parameter' => env('OPENAI_TOKEN_LIMIT_PARAMETER', 'max_completion_tokens'),
    ],
    'deepseek' => [
        'api_key' => env('DEEPSEEK_API_KEY'),
        'base_url' => env('DEEPSEEK_BASE_URL', 'https://api.deepseek.com'),
        'model' => env('DEEPSEEK_MODEL', 'deepseek-flash'),
    ],
];
