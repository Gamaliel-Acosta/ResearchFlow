<?php

return [
    'enabled' => filter_var(env('ENABLE_DEMO_SEEDING', false), FILTER_VALIDATE_BOOL),
    'accounts' => [
        'admin' => [
            'email' => env('DEMO_ADMIN_EMAIL'),
            'password' => env('DEMO_ADMIN_PASSWORD'),
        ],
        'coordinator' => [
            'email' => env('DEMO_COORDINATOR_EMAIL'),
            'password' => env('DEMO_COORDINATOR_PASSWORD'),
        ],
        'researcher' => [
            'email' => env('DEMO_RESEARCHER_EMAIL'),
            'password' => env('DEMO_RESEARCHER_PASSWORD'),
        ],
        'student' => [
            'email' => env('DEMO_STUDENT_EMAIL'),
            'password' => env('DEMO_STUDENT_PASSWORD'),
        ],
        'evaluator' => [
            'email' => env('DEMO_EVALUATOR_EMAIL'),
            'password' => env('DEMO_EVALUATOR_PASSWORD'),
        ],
        'evaluator_secondary' => [
            'email' => env('DEMO_SECONDARY_EVALUATOR_EMAIL'),
            'password' => env('DEMO_SECONDARY_EVALUATOR_PASSWORD'),
        ],
    ],
];
