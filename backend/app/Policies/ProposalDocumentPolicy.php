<?php

namespace App\Policies;

use App\Models\ProposalDocument;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

class ProposalDocumentPolicy
{
    public function view(User $user, ProposalDocument $document): bool
    {
        return $user->active
            && Gate::allows('viewDocuments', $document->revision);
    }
}
