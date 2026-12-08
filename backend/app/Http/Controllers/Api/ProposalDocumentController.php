<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProposalDocumentResource;
use App\Models\Proposal;
use App\Models\ProposalDocument;
use App\Models\ProposalRevision;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class ProposalDocumentController extends Controller
{
    public function index(Proposal $proposal, ProposalRevision $revision): JsonResponse
    {
        $this->assertRevisionBelongsToProposal($proposal, $revision);
        Gate::authorize('viewDocuments', $revision);

        return ProposalDocumentResource::collection(
            $revision->documents()->latest()->get()
        )->response();
    }

    public function store(
        Request $request,
        Proposal $proposal,
        ProposalRevision $revision
    ): JsonResponse {
        $this->assertRevisionBelongsToProposal($proposal, $revision);
        Gate::authorize('uploadDocument', [$proposal, $revision]);

        $validated = $request->validate([
            'file' => [
                'required',
                'file',
                'max:15360',
                'mimetypes:application/pdf',
                'mimes:pdf',
                'extensions:pdf',
            ],
        ]);

        $file = $validated['file'];
        $mimeType = $file->getMimeType();
        $signature = file_get_contents($file->getRealPath(), false, null, 0, 5);
        if ($mimeType !== 'application/pdf' || $signature !== '%PDF-') {
            throw ValidationException::withMessages([
                'file' => 'El archivo debe ser un documento PDF válido.',
            ]);
        }

        $diskName = (string) config('filesystems.default');
        if (config("filesystems.disks.{$diskName}.visibility") !== 'private') {
            throw new RuntimeException('El disco configurado para documentos debe ser privado.');
        }
        $originalName = preg_replace(
            '/[^\pL\pN._ -]/u',
            '_',
            $file->getClientOriginalName()
        ) ?: 'documento.pdf';

        $path = null;
        try {
            $path = $file->store(
                'proposal-documents/'.$proposal->id.'/'.$revision->id,
                $diskName
            );
            if (! is_string($path) || ! Storage::disk($diskName)->exists($path)) {
                throw new RuntimeException('No fue posible almacenar el documento de la propuesta.');
            }

            $document = DB::transaction(function () use (
                $request,
                $proposal,
                $revision,
                $diskName,
                $path,
                $originalName,
                $mimeType,
                $file
            ) {
                $lockedProposal = Proposal::query()
                    ->whereKey($proposal->id)
                    ->lockForUpdate()
                    ->firstOrFail();
                $lockedRevision = ProposalRevision::query()
                    ->whereKey($revision->id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $this->assertRevisionBelongsToProposal($lockedProposal, $lockedRevision);
                Gate::authorize('uploadDocument', [$lockedProposal, $lockedRevision]);

                return ProposalDocument::create([
                    'proposal_id' => $lockedProposal->id,
                    'proposal_revision_id' => $lockedRevision->id,
                    'uploaded_by' => $request->user()->id,
                    'disk' => $diskName,
                    'storage_path' => $path,
                    'original_name' => mb_substr($originalName, 0, 255),
                    'mime_type' => $mimeType,
                    'size' => $file->getSize(),
                    'sha256' => hash_file('sha256', $file->getRealPath()),
                ]);
            });
        } catch (Throwable $exception) {
            if (is_string($path)) {
                Storage::disk($diskName)->delete($path);
            }
            throw $exception;
        }

        return (new ProposalDocumentResource($document))
            ->response()
            ->setStatusCode(201);
    }

    public function download(
        Proposal $proposal,
        ProposalRevision $revision,
        ProposalDocument $document
    ) {
        $this->assertRevisionBelongsToProposal($proposal, $revision);
        abort_unless(
            $document->proposal_id === $proposal->id
                && $document->proposal_revision_id === $revision->id,
            404
        );
        Gate::authorize('view', $document);

        $disk = Storage::disk($document->disk);
        abort_unless(
            $disk->exists($document->storage_path),
            404,
            'El documento de la propuesta no está disponible.'
        );

        return $disk->download($document->storage_path, $document->original_name, [
            'Content-Type' => 'application/pdf',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function assertRevisionBelongsToProposal(
        Proposal $proposal,
        ProposalRevision $revision
    ): void {
        abort_unless($revision->proposal_id === $proposal->id, 404);
    }
}
