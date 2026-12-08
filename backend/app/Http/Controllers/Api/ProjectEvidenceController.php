<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectEvidenceResource;
use App\Models\Project;
use App\Models\ProjectEvidence;
use App\Models\ProjectTask;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class ProjectEvidenceController extends Controller
{
    public function index(Project $project): JsonResponse
    {
        Gate::authorize('view', $project);
        $evidences = $project->evidences()
            ->with(['uploader', 'task'])
            ->latest('uploaded_at')
            ->get()
            ->filter(fn (ProjectEvidence $evidence) => Gate::allows('view', $evidence))
            ->values();

        return ProjectEvidenceResource::collection($evidences)->response();
    }

    public function store(Request $request, Project $project, ProjectTask $task): JsonResponse
    {
        abort_unless($task->project_id === $project->id, 404);
        Gate::authorize('uploadEvidence', [$project, $task]);

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:20480', 'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,png,jpg,jpeg,txt,csv'],
            'description' => ['nullable', 'string', 'max:5000'],
            'classification' => ['required', 'in:public,internal,confidential'],
        ]);

        if ($request->user()->hasRole('student') && $validated['classification'] !== 'confidential') {
            throw ValidationException::withMessages([
                'classification' => 'Las evidencias cargadas por estudiantes se clasifican como confidenciales.',
            ]);
        }

        $file = $validated['file'];
        $originalName = preg_replace('/[^\pL\pN._ -]/u', '_', $file->getClientOriginalName()) ?: 'evidence';
        $diskName = (string) config('filesystems.default');
        if (config("filesystems.disks.{$diskName}.visibility") !== 'private') {
            throw new RuntimeException('El disco configurado para evidencias debe ser privado.');
        }
        $path = null;
        try {
            $evidence = DB::transaction(function () use (
                $project,
                $task,
                $request,
                $validated,
                $file,
                $originalName,
                $diskName,
                &$path
            ) {
                $lockedProject = Project::query()->whereKey($project->id)->lockForUpdate()->firstOrFail();
                $lockedTask = ProjectTask::query()->whereKey($task->id)->lockForUpdate()->firstOrFail();
                abort_unless($lockedTask->project_id === $lockedProject->id, 404);
                Gate::authorize('uploadEvidence', [$lockedProject, $lockedTask]);

                if ($lockedProject->status !== Project::STATUS_ACTIVE) {
                    throw ValidationException::withMessages([
                        'project' => 'No se pueden cargar evidencias en un proyecto que no está activo.',
                    ]);
                }

                $path = $file->store('project-evidence/'.$lockedProject->id, $diskName);
                if (! is_string($path) || ! Storage::disk($diskName)->exists($path)) {
                    throw new RuntimeException('No fue posible almacenar el archivo de evidencia.');
                }

                return ProjectEvidence::create([
                    'project_id' => $lockedProject->id,
                    'task_id' => $lockedTask->id,
                    'uploaded_by' => $request->user()->id,
                    'classification' => $validated['classification'],
                    'disk' => $diskName,
                    'storage_path' => $path,
                    'original_name' => mb_substr($originalName, 0, 255),
                    'mime_type' => $file->getMimeType() ?: 'application/octet-stream',
                    'size' => $file->getSize(),
                    'sha256' => hash_file('sha256', $file->getRealPath()),
                    'description' => $validated['description'] ?? null,
                    'uploaded_at' => now(),
                ]);
            });
        } catch (Throwable $exception) {
            if ($path) {
                Storage::disk($diskName)->delete($path);
            }
            throw $exception;
        }

        return (new ProjectEvidenceResource($evidence->load(['uploader', 'task'])))
            ->response()
            ->setStatusCode(201);
    }

    public function download(ProjectEvidence $evidence)
    {
        Gate::authorize('view', $evidence);

        $disk = Storage::disk($evidence->disk);
        abort_unless($disk->exists($evidence->storage_path), 404, 'El archivo de evidencia no está disponible.');

        return $disk->download($evidence->storage_path, $evidence->original_name, [
            'Content-Type' => $evidence->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
