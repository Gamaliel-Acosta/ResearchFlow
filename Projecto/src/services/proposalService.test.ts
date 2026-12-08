import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import { proposalService, type CreateProposalPayload } from './proposalService';
import type {
  Proposal,
  ProposalBackendResponse,
  ProposalDocument,
  ProposalRevisionResource,
} from '../types/proposals';

vi.mock('./api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('../config/demoMode', () => ({
  isDemoModeEnabled: vi.fn(),
}));

const draftResponse: ProposalBackendResponse = {
  id: 'proposal-123',
  researcher_id: 'researcher-123',
  title: 'A focused research proposal',
  description: 'A sufficiently detailed summary for this proposal.',
  category: 'Research',
  metadata: { collaborators: ['Co-researcher'] },
  status: 'draft',
  current_revision_id: 'revision-123',
  current_revision: {
    id: 'revision-123',
    revision_number: 1,
    status: 'draft',
    submitted_at: null,
  },
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  owner: {
    id: 'researcher-123',
    name: 'Researcher',
    email: 'researcher@example.test',
  },
};

const submittedRevision: ProposalRevisionResource = {
  id: 'revision-123',
  proposal_id: 'proposal-123',
  parent_revision_id: null,
  revision_number: 1,
  title: draftResponse.title,
  description: draftResponse.description,
  category: draftResponse.category || null,
  metadata: draftResponse.metadata || null,
  status: 'submitted',
  submitted_at: '2026-12-01T10:05:00Z',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:05:00Z',
};

const uploadedDocument: ProposalDocument = {
  id: 'document-123',
  proposal_id: 'proposal-123',
  proposal_revision_id: 'revision-123',
  uploaded_by: 'researcher-123',
  file_name: 'proposal.pdf',
  mime_type: 'application/pdf',
  size: 1024,
  sha256: 'a'.repeat(64),
  created_at: '2026-12-01T10:01:00Z',
};

const payload: CreateProposalPayload = {
  title: draftResponse.title,
  description: draftResponse.description,
  category: draftResponse.category,
  collaborators: ['Co-researcher'],
  budget: 120000,
  durationMonths: 12,
};

describe('proposalService creation and submission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isDemoModeEnabled).mockReturnValue(false);
  });

  it('saves a draft without calling the submission endpoint', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: draftResponse },
    } as never);

    const proposal = await proposalService.createProposal(payload);

    expect(proposal.status).toBe('draft');
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/api/proposals', expect.objectContaining({
      title: payload.title,
      description: payload.description,
      category: payload.category,
    }));
  });

  it('creates then submits the current revision and returns the Laravel revision resource', async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { data: draftResponse } } as never)
      .mockResolvedValueOnce({ data: { data: submittedRevision } } as never);
    const onDraftCreated = vi.fn();

    const result = await proposalService.createAndSubmitProposal(payload, onDraftCreated);

    expect(api.post).toHaveBeenNthCalledWith(1, '/api/proposals', expect.any(Object));
    expect(api.post).toHaveBeenNthCalledWith(
      2,
      '/api/proposals/proposal-123/revisions/revision-123/submit',
    );
    expect(result.revision).toEqual(submittedRevision);
    expect(result.revision.status).toBe('submitted');
    expect(onDraftCreated).toHaveBeenCalledWith(expect.objectContaining({
      id: 'proposal-123',
      status: 'draft',
      activeRevisionId: 'revision-123',
    }), false, true);
  });

  it('does not send after draft creation fails', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new Error('create failed'));

    await expect(proposalService.createAndSubmitProposal(payload)).rejects.toThrow('create failed');

    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('preserves the created draft when submission fails so the caller can retry it', async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { data: draftResponse } } as never)
      .mockRejectedValueOnce(new Error('submit failed'));
    const onDraftCreated = vi.fn<(proposal: Proposal, useDemoMode: boolean) => void>();

    await expect(
      proposalService.createAndSubmitProposal(payload, onDraftCreated),
    ).rejects.toThrow('submit failed');

    const [savedDraft] = onDraftCreated.mock.calls[0];
    expect(savedDraft).toEqual(expect.objectContaining({ id: 'proposal-123', status: 'draft' }));
    expect(api.post).toHaveBeenCalledTimes(2);

    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: submittedRevision },
    } as never);
    await proposalService.submitProposal(savedDraft.id, savedDraft.activeRevisionId, false);

    expect(api.post).toHaveBeenNthCalledWith(
      3,
      '/api/proposals/proposal-123/revisions/revision-123/submit',
    );
  });

  it('uploads the selected PDF as multipart data before submitting the revision', async () => {
    const pdf = new File(['%PDF-1.4'], 'proposal.pdf', { type: 'application/pdf' });
    const payloadWithPdf = { ...payload, documentFile: pdf };
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { data: draftResponse } } as never)
      .mockResolvedValueOnce({ data: { data: uploadedDocument } } as never)
      .mockResolvedValueOnce({ data: { data: submittedRevision } } as never);
    const onDraftCreated = vi.fn();

    await proposalService.createAndSubmitProposal(payloadWithPdf, onDraftCreated);

    expect(api.post).toHaveBeenNthCalledWith(1, '/api/proposals', expect.any(Object));
    const uploadCall = vi.mocked(api.post).mock.calls[1];
    expect(uploadCall[0]).toBe(
      '/api/proposals/proposal-123/revisions/revision-123/documents',
    );
    expect(uploadCall[1]).toBeInstanceOf(FormData);
    expect((uploadCall[1] as FormData).get('file')).toBe(pdf);
    expect(api.post).toHaveBeenNthCalledWith(
      3,
      '/api/proposals/proposal-123/revisions/revision-123/submit',
    );
    expect(onDraftCreated).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ documentFileName: 'proposal.pdf' }),
      false,
      true,
    );
  });

  it('does not submit when PDF upload fails and retains the draft for retry', async () => {
    const pdf = new File(['%PDF-1.4'], 'proposal.pdf', { type: 'application/pdf' });
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { data: draftResponse } } as never)
      .mockRejectedValueOnce(new Error('upload failed'));
    const onDraftCreated = vi.fn();

    await expect(
      proposalService.createAndSubmitProposal({ ...payload, documentFile: pdf }, onDraftCreated),
    ).rejects.toThrow('upload failed');

    expect(onDraftCreated).toHaveBeenCalledWith(expect.objectContaining({
      id: 'proposal-123',
      status: 'draft',
    }), false, false);
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('retains the uploaded document on the draft when the subsequent submission fails', async () => {
    const pdf = new File(['%PDF-1.4'], 'proposal.pdf', { type: 'application/pdf' });
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { data: draftResponse } } as never)
      .mockResolvedValueOnce({ data: { data: uploadedDocument } } as never)
      .mockRejectedValueOnce(new Error('submit failed'));
    const onDraftCreated = vi.fn();

    await expect(
      proposalService.createAndSubmitProposal({ ...payload, documentFile: pdf }, onDraftCreated),
    ).rejects.toThrow('submit failed');

    expect(api.post).toHaveBeenCalledTimes(3);
    expect(onDraftCreated).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 'proposal-123',
        status: 'draft',
        documentFileName: 'proposal.pdf',
      }),
      false,
      true,
    );
  });

  it('rejects a response that does not confirm the submitted revision', async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { data: draftResponse } } as never)
      .mockResolvedValueOnce({
        data: { data: { ...submittedRevision, status: 'draft' } },
      } as never);

    await expect(proposalService.createAndSubmitProposal(payload))
      .rejects.toThrow('El backend no confirmó el envío de la revisión.');

    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('keeps demo creation and submission isolated if demo mode changes mid-operation', async () => {
    vi.mocked(isDemoModeEnabled).mockReturnValue(true);
    const onDraftCreated = vi.fn(() => {
      vi.mocked(isDemoModeEnabled).mockReturnValue(false);
    });

    const result = await proposalService.createAndSubmitProposal(payload, onDraftCreated);

    expect(api.post).not.toHaveBeenCalled();
    expect(onDraftCreated).toHaveBeenCalledWith(expect.objectContaining({
      status: 'draft',
    }), true, true);
    expect(result.useDemoMode).toBe(true);
    expect(result.revision.status).toBe('submitted');
  });
});
