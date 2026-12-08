<?php

namespace App\Services\AI;

enum AssistantIntent: string
{
    case GENERAL = 'general';
    case AMBIGUOUS = 'ambiguous';
    case PROPOSAL_STATUS = 'proposal_status';
    case PROPOSAL_SUMMARY = 'proposal_summary';
    case EVALUATION_RESULT = 'evaluation_result';
    case EVALUATION_COMMENTS = 'evaluation_comments';
    case PROJECT_OVERVIEW = 'project_overview';
    case PROJECT_TASKS = 'project_tasks';
    case PROJECT_MILESTONES = 'project_milestones';
    case PROJECT_EVIDENCE = 'project_evidence';
    case ADMINISTRATION = 'administration';
}
