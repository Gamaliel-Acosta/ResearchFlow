<?php

namespace Tests\Feature;

use App\Models\CoordinatorDecision;
use App\Models\CoordinatorInstitution;
use App\Models\Evaluation;
use App\Models\EvaluationRubric;
use App\Models\Institution;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use App\Services\EvaluationScoringService;
use App\Services\ProposalActivationReadinessService;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\EvaluationRubricSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class EvaluationModuleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
        ]);
        $this->seed(EvaluationRubricSeeder::class);
    }

    public function test_active_rubric_has_six_fixed_criteria_and_descriptors(): void
    {
        $evaluator = $this->createUser(['evaluator']);

        $response = $this->authenticatedRequest($evaluator)
            ->getJson('/api/evaluation-rubrics/active')
            ->assertOk()
            ->assertJsonPath('data.version', '1.0')
            ->assertJsonPath('data.maximum_score', '100.00')
            ->assertJsonCount(6, 'data.criteria');

        $criteria = $response->json('data.criteria');
        $this->assertSame(
            100.0,
            array_sum(array_map(
                fn (array $criterion): float => (float) $criterion['weight'],
                $criteria
            ))
        );
        $this->assertCount(5, $criteria[0]['descriptors']['levels']);
        $this->assertCount(5, $criteria[0]['descriptors']['aspects']);
    }

    public function test_database_seeder_installs_rubric_idempotently_without_creating_users(): void
    {
        config([
            'app.env' => 'production',
            'demo.enabled' => false,
        ]);

        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('evaluation_rubrics', 1);
        $this->assertDatabaseCount('evaluation_criteria', 6);
        $this->assertSame(0, User::query()->count());
    }

    public function test_rubric_is_not_available_to_non_evaluators(): void
    {
        $researcher = $this->createUser(['researcher']);

        $this->authenticatedRequest($researcher)
            ->getJson('/api/evaluation-rubrics/active')
            ->assertForbidden();
    }

    public function test_verdict_values_are_restricted_to_institutional_values(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );

        $this->authenticatedRequest($evaluator)
            ->postJson("/api/evaluator/assignments/{$assignment->id}/evaluation/submit", [
                'verdict' => 'approved',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['verdict']);
    }

    public function test_scoring_uses_weight_formula_and_verdict_ranges(): void
    {
        $rubric = EvaluationRubric::query()->with('criteria')->firstOrFail();
        $criteria = $rubric->criteria;
        $service = app(EvaluationScoringService::class);

        $responsesFor = function (array $scores) use ($criteria): array {
            return $criteria->values()->map(fn ($criterion, $index) => [
                'criterion_id' => $criterion->id,
                'score' => $scores[$index],
                'observations' => $scores[$index] <= 2 ? 'Observación necesaria.' : null,
            ])->all();
        };

        $this->assertSame(
            ['calculated_score' => '100.00', 'suggested_verdict' => 'favorable'],
            $service->calculate($rubric, $responsesFor([4, 4, 4, 4, 4, 4]))
        );
        $this->assertSame(
            ['calculated_score' => '85.00', 'suggested_verdict' => 'favorable'],
            $service->calculate($rubric, $responsesFor([3, 4, 3, 4, 3, 3]))
        );
        $this->assertSame(
            ['calculated_score' => '70.00', 'suggested_verdict' => 'requires_changes'],
            $service->calculate($rubric, $responsesFor([2, 3, 3, 3, 3, 3]))
        );
        $this->assertSame(
            ['calculated_score' => '68.75', 'suggested_verdict' => 'unfavorable'],
            $service->calculate($rubric, $responsesFor([3, 3, 3, 2, 3, 3]))
        );
    }

    public function test_assignment_requires_coordinator_in_proposal_institution_and_active_evaluators(): void
    {
        [$admin, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;

        $response = $this->authenticatedRequest($coordinator)
            ->postJson($this->assignmentRoute($proposal, $revision), [
                'evaluator_ids' => [$evaluator->id],
            ])
            ->assertCreated()
            ->assertJsonPath('data.0.status', 'assigned');

        $this->assertDatabaseHas('proposal_revision_evaluators', [
            'proposal_revision_id' => $revision->id,
            'evaluator_id' => $evaluator->id,
            'assigned_by' => $coordinator->id,
        ]);

        $this->authenticatedRequest($coordinator)
            ->postJson($this->assignmentRoute($proposal, $revision), [
                'evaluator_ids' => [$evaluator->id],
            ])
            ->assertUnprocessable();

        $inactiveEvaluator = $this->createUser(['evaluator'], active: false);
        $this->authenticatedRequest($coordinator)
            ->postJson($this->assignmentRoute($proposal, $revision), [
                'evaluator_ids' => [$inactiveEvaluator->id],
            ])
            ->assertUnprocessable();
    }

    public function test_coordinator_cannot_assign_evaluators_outside_scope_or_to_an_unassigned_proposal(): void
    {
        [, $coordinator] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $otherInstitution = Institution::create([
            'name' => 'Other Institution',
            'code' => 'OTHER',
            'is_active' => true,
        ]);
        $proposal = $this->createSubmittedProposal($researcher, $otherInstitution);
        $evaluator = $this->createUser(['evaluator']);

        $this->authenticatedRequest($coordinator)
            ->postJson($this->assignmentRoute($proposal, $proposal->currentRevision), [
                'evaluator_ids' => [$evaluator->id],
            ])
            ->assertForbidden();
    }

    public function test_coordinator_can_list_assignments_only_for_proposals_in_its_institutional_scope(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;
        $assignment = $this->createAssignment($revision, $evaluator, $coordinator);

        $this->authenticatedRequest($coordinator)
            ->getJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/assignments")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assignment->id)
            ->assertJsonPath('data.0.evaluator_id', $evaluator->id)
            ->assertJsonPath('data.0.evaluator_name', $evaluator->name)
            ->assertJsonPath('data.0.proposal.owner.name', $researcher->name);

        $otherCoordinator = $this->createUser(['coordinator']);
        $this->authenticatedRequest($otherCoordinator)
            ->getJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/assignments")
            ->assertForbidden();

        $this->authenticatedRequest($evaluator)
            ->getJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/assignments")
            ->assertForbidden();
    }

    public function test_evaluator_can_only_view_their_own_assignments(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $otherEvaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );

        $this->authenticatedRequest($evaluator)
            ->getJson('/api/evaluator/assignments')
            ->assertOk()
            ->assertJsonPath('data.0.id', $assignment->id);

        $this->authenticatedRequest($otherEvaluator)
            ->getJson("/api/evaluator/assignments/{$assignment->id}")
            ->assertNotFound();
    }

    public function test_evaluator_can_save_draft_but_incomplete_evaluation_cannot_be_submitted(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );
        $criterion = EvaluationRubric::query()->firstOrFail()->criteria()->firstOrFail();

        $this->authenticatedRequest($evaluator)
            ->putJson("/api/evaluator/assignments/{$assignment->id}/evaluation", [
                'responses' => [[
                    'criterion_id' => $criterion->id,
                    'score' => 3,
                    'observations' => null,
                ]],
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'draft');

        $this->authenticatedRequest($evaluator)
            ->postJson("/api/evaluator/assignments/{$assignment->id}/evaluation/submit", [
                'verdict' => 'favorable',
            ])
            ->assertUnprocessable();
    }

    public function test_low_scores_require_observations_and_verdict_override_requires_justification(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );
        $criteria = EvaluationRubric::query()->firstOrFail()->criteria;
        $responses = $criteria->values()->map(fn ($criterion, $index) => [
            'criterion_id' => $criterion->id,
            'score' => $index === 0 ? 2 : 4,
            'observations' => null,
        ])->all();

        $this->authenticatedRequest($evaluator)
            ->putJson("/api/evaluator/assignments/{$assignment->id}/evaluation", [
                'responses' => $responses,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['responses.0.observations']);

        $responses[0]['observations'] = 'Insuficiente evidencia.';
        $this->authenticatedRequest($evaluator)
            ->putJson("/api/evaluator/assignments/{$assignment->id}/evaluation", [
                'responses' => $responses,
                'verdict' => 'unfavorable',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['verdict_justification']);
    }

    public function test_submitted_evaluation_is_immutable_and_assignment_is_completed(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );
        $this->saveCompleteEvaluation($evaluator, $assignment, 4, 'favorable');

        $this->authenticatedRequest($evaluator)
            ->postJson("/api/evaluator/assignments/{$assignment->id}/evaluation/submit", [
                'verdict' => 'favorable',
            ])
            ->assertOk()
            ->assertJsonPath('data.calculated_score', '100.00')
            ->assertJsonPath('data.suggested_verdict', 'favorable')
            ->assertJsonPath('data.rubric.version', '1.0')
            ->assertJsonPath('data.verdict', 'favorable');

        $this->assertDatabaseHas('proposal_revision_evaluators', [
            'id' => $assignment->id,
            'status' => 'completed',
        ]);

        $this->authenticatedRequest($evaluator)
            ->putJson("/api/evaluator/assignments/{$assignment->id}/evaluation", [
                'general_comments' => 'Attempted change',
            ])
            ->assertUnprocessable();
    }

    public function test_evaluator_can_submit_a_different_verdict_with_required_justification(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );
        $criteria = EvaluationRubric::query()->firstOrFail()->criteria;
        $responses = $criteria->values()->map(fn ($criterion) => [
            'criterion_id' => $criterion->id,
            'score' => 2,
            'observations' => 'Evidencia insuficiente.',
        ])->all();

        $this->authenticatedRequest($evaluator)
            ->putJson("/api/evaluator/assignments/{$assignment->id}/evaluation", [
                'responses' => $responses,
                'verdict' => 'favorable',
                'verdict_justification' => 'Justificación institucional.',
            ])
            ->assertOk()
            ->assertJsonPath('data.suggested_verdict', 'unfavorable');

        $this->authenticatedRequest($evaluator)
            ->postJson("/api/evaluator/assignments/{$assignment->id}/evaluation/submit", [
                'verdict' => 'favorable',
                'verdict_justification' => 'Justificación institucional.',
            ])
            ->assertOk()
            ->assertJsonPath('data.verdict', 'favorable')
            ->assertJsonPath('data.verdict_justification', 'Justificación institucional.');
    }

    public function test_coordinator_can_cancel_assignment_with_audit_metadata(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $assignment = $this->createAssignment(
            $proposal->currentRevision,
            $evaluator,
            $coordinator
        );

        $this->authenticatedRequest($coordinator)
            ->deleteJson("/api/coordinator/assignments/{$assignment->id}", [
                'cancellation_reason' => 'Cambio de disponibilidad.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertDatabaseHas('proposal_revision_evaluators', [
            'id' => $assignment->id,
            'cancelled_by' => $coordinator->id,
            'cancellation_reason' => 'Cambio de disponibilidad.',
        ]);

        $this->authenticatedRequest($coordinator)
            ->postJson($this->assignmentRoute($proposal, $proposal->currentRevision), [
                'evaluator_ids' => [$evaluator->id],
            ])
            ->assertCreated();
    }

    public function test_coordinator_decisions_are_audited_and_feedback_is_hidden_until_decision(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher', 'coordinator']);
        $evaluatorOne = $this->createUser(['evaluator']);
        $evaluatorTwo = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;
        $assignmentOne = $this->createAssignment($revision, $evaluatorOne, $coordinator);
        $assignmentTwo = $this->createAssignment($revision, $evaluatorTwo, $coordinator);

        $this->saveCompleteEvaluation($evaluatorOne, $assignmentOne, 4, 'favorable');
        $this->saveCompleteEvaluation($evaluatorTwo, $assignmentTwo, 4, 'favorable');
        $draftEvaluator = $this->createUser(['evaluator']);
        $draftAssignment = $this->createAssignment($revision, $draftEvaluator, $coordinator);
        Evaluation::create([
            'assignment_id' => $draftAssignment->id,
            'rubric_id' => EvaluationRubric::query()->firstOrFail()->id,
            'status' => 'draft',
        ]);
        foreach ([[$evaluatorOne, $assignmentOne], [$evaluatorTwo, $assignmentTwo]] as [$evaluator, $assignment]) {
            $this->authenticatedRequest($evaluator)
                ->postJson("/api/evaluator/assignments/{$assignment->id}/evaluation/submit", [
                    'verdict' => 'favorable',
                ])
                ->assertOk();
        }

        $evaluationsResponse = $this->authenticatedRequest($coordinator)
            ->getJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/evaluations")
            ->assertOk()
            ->assertJsonCount(2, 'data');
        $this->assertIsString($evaluationsResponse->json('data.0.evaluator_id'));

        $this->authenticatedRequest($researcher)
            ->getJson("/api/proposals/{$proposal->id}/feedback")
            ->assertForbidden();

        $decisionUrl = "/api/proposals/{$proposal->id}/revisions/{$revision->id}/decision";
        $this->authenticatedRequest($coordinator)
            ->postJson($decisionUrl, [
                'decision' => 'requires_changes',
                'observations' => 'Se requieren ajustes.',
            ])
            ->assertCreated();
        $this->authenticatedRequest($coordinator)
            ->postJson($decisionUrl, [
                'decision' => 'favorable',
                'observations' => 'Revisión favorable.',
            ])
            ->assertCreated();

        $this->assertDatabaseCount('coordinator_decisions', 2);
        $this->authenticatedRequest($coordinator)
            ->getJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/decisions")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.decision_number', 1)
            ->assertJsonPath('data.1.decision_number', 2);
        $this->authenticatedRequest($researcher)
            ->getJson("/api/proposals/{$proposal->id}/feedback")
            ->assertOk()
            ->assertJsonPath('data.decision.decision', 'favorable')
            ->assertJsonCount(2, 'data.evaluations')
            ->assertJsonMissingPath('data.evaluations.0.evaluator_id');
    }

    public function test_coordinator_cannot_decide_or_publish_feedback_outside_scope(): void
    {
        [, $coordinator] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $institution = Institution::create([
            'name' => 'Foreign institution',
            'code' => 'FOREIGN',
            'is_active' => true,
        ]);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;

        $this->authenticatedRequest($coordinator)
            ->postJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/decision", [
                'decision' => 'favorable',
            ])
            ->assertForbidden();
    }

    public function test_proposals_without_institution_are_hidden_from_coordinators(): void
    {
        [, $coordinator] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $proposal = $this->createSubmittedProposal($researcher, null);

        $this->authenticatedRequest($coordinator)
            ->getJson('/api/proposals')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->authenticatedRequest($coordinator)
            ->getJson("/api/proposals/{$proposal->id}")
            ->assertForbidden();
    }

    public function test_coordinator_can_list_only_proposals_in_assigned_institutions(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $own = $this->createSubmittedProposal($researcher, $institution);
        $foreignInstitution = Institution::create([
            'name' => 'Foreign',
            'code' => 'FOR'.Str::upper(Str::random(3)),
            'is_active' => true,
        ]);
        $this->createSubmittedProposal($researcher, $foreignInstitution);

        $this->authenticatedRequest($coordinator)
            ->getJson('/api/proposals')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $own->id);
    }

    public function test_admin_manages_institutions_but_receives_no_academic_permissions(): void
    {
        $admin = $this->createUser(['admin']);
        $researcher = $this->createUser(['researcher']);
        $proposal = $this->createSubmittedProposal($researcher, null);

        $institution = $this->authenticatedRequest($admin)
            ->postJson('/api/admin/institutions', [
                'name' => 'Authorized Institution',
                'code' => 'AUTH',
            ])
            ->assertCreated()
            ->json('data');

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/proposals/{$proposal->id}/institution", [
                'institution_id' => $institution['id'],
            ])
            ->assertOk()
            ->assertJsonPath('data.institution_id', $institution['id']);

        $this->authenticatedRequest($admin)
            ->getJson("/api/proposals/{$proposal->id}")
            ->assertForbidden();
    }

    public function test_admin_can_assign_and_revoke_coordinator_scope_but_cannot_assign_self(): void
    {
        $admin = $this->createUser(['admin']);
        $coordinator = $this->createUser(['coordinator']);
        $institution = Institution::create([
            'name' => 'Institution',
            'code' => 'INST',
            'is_active' => true,
        ]);

        $this->authenticatedRequest($admin)
            ->postJson("/api/admin/institutions/{$institution->id}/coordinators", [
                'coordinator_id' => $admin->id,
            ])
            ->assertUnprocessable();

        $this->authenticatedRequest($admin)
            ->postJson("/api/admin/institutions/{$institution->id}/coordinators", [
                'coordinator_id' => $coordinator->id,
            ])
            ->assertCreated();

        $this->authenticatedRequest($admin)
            ->getJson("/api/admin/coordinators/{$coordinator->id}/institutions")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->authenticatedRequest($admin)
            ->deleteJson(
                "/api/admin/institutions/{$institution->id}/coordinators/{$coordinator->id}"
            )
            ->assertOk();

        $this->assertDatabaseHas('coordinator_institutions', [
            'coordinator_id' => $coordinator->id,
            'institution_id' => $institution->id,
            'revoked_by' => $admin->id,
        ]);
    }

    public function test_revoking_coordinator_scope_removes_proposal_access_immediately(): void
    {
        [$admin, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);

        $this->authenticatedRequest($coordinator)
            ->getJson("/api/proposals/{$proposal->id}")
            ->assertOk();

        $this->authenticatedRequest($admin)
            ->deleteJson(
                "/api/admin/institutions/{$institution->id}/coordinators/{$coordinator->id}"
            )
            ->assertOk();

        $this->authenticatedRequest($coordinator)
            ->getJson("/api/proposals/{$proposal->id}")
            ->assertForbidden();
    }

    public function test_coordinator_cannot_expand_own_institution_scope(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $otherInstitution = Institution::create([
            'name' => 'Other',
            'code' => 'OTHER2',
            'is_active' => true,
        ]);

        $this->authenticatedRequest($coordinator)
            ->postJson("/api/admin/institutions/{$otherInstitution->id}/coordinators", [
                'coordinator_id' => $coordinator->id,
            ])
            ->assertForbidden();

        $this->assertDatabaseMissing('coordinator_institutions', [
            'coordinator_id' => $coordinator->id,
            'institution_id' => $otherInstitution->id,
        ]);
    }

    public function test_br01_requires_two_distinct_favorable_evaluators_on_current_revision_and_favorable_latest_decision(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluatorOne = $this->createUser(['evaluator']);
        $evaluatorTwo = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;
        $assignmentOne = $this->createAssignment($revision, $evaluatorOne, $coordinator);
        $assignmentTwo = $this->createAssignment($revision, $evaluatorTwo, $coordinator);
        $this->createSubmittedEvaluation($assignmentOne, 'favorable');

        $readiness = app(ProposalActivationReadinessService::class);
        $this->assertFalse($readiness->isReady($proposal));

        $this->createSubmittedEvaluation($assignmentTwo, 'favorable');
        $this->assertFalse($readiness->isReady($proposal));

        CoordinatorDecision::create([
            'proposal_id' => $proposal->id,
            'revision_id' => $revision->id,
            'coordinator_id' => $coordinator->id,
            'decision_number' => 1,
            'decision' => 'unfavorable',
            'decided_at' => now(),
        ]);
        $this->assertFalse($readiness->isReady($proposal));

        CoordinatorDecision::create([
            'proposal_id' => $proposal->id,
            'revision_id' => $revision->id,
            'coordinator_id' => $coordinator->id,
            'decision_number' => 2,
            'decision' => 'favorable',
            'decided_at' => now()->addSecond(),
        ]);
        $this->assertTrue($readiness->isReady($proposal->refresh()));
    }

    public function test_br01_does_not_count_duplicate_evaluator_or_previous_revision(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluator = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $oldRevision = $proposal->currentRevision;
        $oldAssignment = $this->createAssignment($oldRevision, $evaluator, $coordinator);
        $this->createSubmittedEvaluation($oldAssignment, 'favorable');
        $this->createSubmittedEvaluation(
            $this->createAssignment($oldRevision, $evaluator, $coordinator),
            'favorable'
        );
        CoordinatorDecision::create([
            'proposal_id' => $proposal->id,
            'revision_id' => $oldRevision->id,
            'coordinator_id' => $coordinator->id,
            'decision_number' => 1,
            'decision' => 'favorable',
            'decided_at' => now(),
        ]);

        $currentRevision = ProposalRevision::create([
            'proposal_id' => $proposal->id,
            'parent_revision_id' => $oldRevision->id,
            'revision_number' => 2,
            'title' => 'Current version',
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);
        $proposal->update(['current_revision_id' => $currentRevision->id]);

        $this->assertFalse(
            app(ProposalActivationReadinessService::class)
                ->isReady($proposal->refresh())
        );
    }

    public function test_br01_requires_submitted_favorable_evaluations_from_different_assignments(): void
    {
        [, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $evaluatorOne = $this->createUser(['evaluator']);
        $evaluatorTwo = $this->createUser(['evaluator']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;

        $this->createSubmittedEvaluation(
            $this->createAssignment($revision, $evaluatorOne, $coordinator),
            'favorable'
        );
        $evaluationTwo = $this->createSubmittedEvaluation(
            $this->createAssignment($revision, $evaluatorTwo, $coordinator),
            'requires_changes'
        );
        CoordinatorDecision::create([
            'proposal_id' => $proposal->id,
            'revision_id' => $revision->id,
            'coordinator_id' => $coordinator->id,
            'decision_number' => 1,
            'decision' => 'favorable',
            'decided_at' => now(),
        ]);

        $readiness = app(ProposalActivationReadinessService::class);
        $this->assertFalse($readiness->isReady($proposal));

        $evaluationTwo->update([
            'status' => Evaluation::STATUS_DRAFT,
            'verdict' => 'favorable',
        ]);
        $this->assertFalse($readiness->isReady($proposal));

        $evaluationTwo->update(['status' => Evaluation::STATUS_SUBMITTED]);
        $this->assertTrue($readiness->isReady($proposal->refresh()));
    }

    private function createUser(array $roles, bool $active = true): User
    {
        $user = User::create([
            'name' => 'Test '.Str::random(5),
            'email' => Str::uuid().'@example.com',
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => $active,
        ]);

        $roleIds = [];
        foreach ($roles as $code) {
            $role = Role::query()->firstOrCreate(['code' => $code]);
            $roleIds[] = $role->id;
        }
        $user->roles()->sync($roleIds);

        return $user->refresh();
    }

    private function createCoordinatorScope(): array
    {
        $admin = $this->createUser(['admin']);
        $coordinator = $this->createUser(['coordinator']);
        $institution = Institution::create([
            'name' => 'Test Institution',
            'code' => 'T'.Str::upper(Str::random(5)),
            'is_active' => true,
        ]);
        CoordinatorInstitution::create([
            'coordinator_id' => $coordinator->id,
            'institution_id' => $institution->id,
            'assigned_by' => $admin->id,
            'assigned_at' => now(),
        ]);

        return [$admin, $coordinator, $institution];
    }

    private function createSubmittedProposal(
        User $researcher,
        ?Institution $institution
    ): Proposal {
        $proposal = Proposal::create([
            'researcher_id' => $researcher->id,
            'institution_id' => $institution?->id,
            'title' => 'Submitted proposal',
            'description' => 'Description',
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);
        $revision = ProposalRevision::create([
            'proposal_id' => $proposal->id,
            'revision_number' => 1,
            'title' => $proposal->title,
            'description' => $proposal->description,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);
        $proposal->update(['current_revision_id' => $revision->id]);

        return $proposal->refresh();
    }

    private function createAssignment(
        ProposalRevision $revision,
        User $evaluator,
        User $assigner
    ): ProposalRevisionEvaluator {
        return ProposalRevisionEvaluator::create([
            'proposal_revision_id' => $revision->id,
            'evaluator_id' => $evaluator->id,
            'status' => 'assigned',
            'assigned_by' => $assigner->id,
            'assigned_at' => now(),
        ]);
    }

    private function saveCompleteEvaluation(
        User $evaluator,
        ProposalRevisionEvaluator $assignment,
        int $score,
        string $verdict,
        ?string $justification = null
    ): void {
        $criteria = EvaluationRubric::query()->firstOrFail()->criteria;
        $this->authenticatedRequest($evaluator)
            ->putJson("/api/evaluator/assignments/{$assignment->id}/evaluation", [
                'responses' => $criteria->map(fn ($criterion) => [
                    'criterion_id' => $criterion->id,
                    'score' => $score,
                    'observations' => $score <= 2 ? 'Observaciones detalladas.' : null,
                ])->all(),
                'verdict' => $verdict,
                'verdict_justification' => $justification,
            ])
            ->assertOk();
    }

    private function createSubmittedEvaluation(
        ProposalRevisionEvaluator $assignment,
        string $verdict
    ): Evaluation {
        $assignment->update([
            'status' => 'completed',
            'completed_at' => now(),
        ]);

        return Evaluation::create([
            'assignment_id' => $assignment->id,
            'rubric_id' => EvaluationRubric::query()->firstOrFail()->id,
            'status' => 'submitted',
            'calculated_score' => 100,
            'suggested_verdict' => 'favorable',
            'verdict' => $verdict,
            'submitted_at' => now(),
        ]);
    }

    private function assignmentRoute(
        Proposal $proposal,
        ProposalRevision $revision
    ): string {
        return "/api/proposals/{$proposal->id}/revisions/{$revision->id}/assignments";
    }

    private function authenticatedRequest(User $user): static
    {
        return $this->actingAs($user)
            ->withSession(['session_version' => (int) $user->session_version])
            ->withHeaders([
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ]);
    }
}
