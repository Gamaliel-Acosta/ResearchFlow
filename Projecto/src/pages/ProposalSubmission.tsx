import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { proposalService, type CreateProposalPayload } from '../services/proposalService';
import type { Proposal, ProposalDocument, ProposalStatus } from '../types/proposals';
import { getApiErrorMessage } from '../utils/apiErrors';
import { isDemoModeEnabled } from '../config/demoMode';
import ResearcherFeedbackView from '../components/evaluations/ResearcherFeedbackView';
import './ProposalSubmission.css';

const researchAreas = [
  'Ingeniería de Software e Inteligencia Artificial',
  'Bioinformática y Cómputo de Alto Rendimiento',
  'Sistemas de Información y Gobernanza de Datos',
  'Ciberseguridad y Redes Confiables',
  'Robótica y Sistemas Embebidos',
];

const statusLabels: Record<ProposalStatus, { label: string; class: string }> = {
  draft: { label: 'Borrador', class: 'draft' },
  submitted: { label: 'Enviada a evaluación', class: 'submitted' },
  in_review: { label: 'En revisión por pares', class: 'in_review' },
  approved: { label: 'Aprobada institucionalmente', class: 'approved' },
  changes_requested: { label: 'Requiere ajustes', class: 'changes_requested' },
  rejected: { label: 'Rechazada', class: 'rejected' },
  active: { label: 'Proyecto activo', class: 'approved' },
};

type PendingSubmission = {
  proposal: Proposal;
  useDemoMode: boolean;
  documentUploaded: boolean;
};

function formatDocumentSize(size: number): string {
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ProposalSubmission() {
  const { user, hasRole } = useAuth();
  const isCoordinator = hasRole('coordinator');
  const isResearcher = hasRole('researcher');

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataDemoMode, setDataDemoMode] = useState(isDemoModeEnabled);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal de creación / edición
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingSubmission, setPendingSubmission] = useState<PendingSubmission | null>(null);
  const [selectedProposal, setSelectedProposal] = useState<Proposal | null>(null);
  const pendingSubmissionRef = useRef<PendingSubmission | null>(null);
  const operationInProgress = useRef(false);
  const loadRequestId = useRef(0);
  const dataDemoModeRef = useRef(dataDemoMode);

  // Form State
  const [title, setTitle] = useState('');
  const [researchArea, setResearchArea] = useState(researchAreas[0]);
  const [abstract, setAbstract] = useState('');
  const [collaboratorsInput, setCollaboratorsInput] = useState('');
  const [budget, setBudget] = useState(150000);
  const [durationMonths, setDurationMonths] = useState(12);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentUploadStatus, setDocumentUploadStatus] = useState<
    'idle' | 'uploading' | 'uploaded' | 'failed'
  >('idle');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [proposalDocuments, setProposalDocuments] = useState<ProposalDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState('');
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);

  const selectedProposalId = selectedProposal?.id;
  const selectedRevisionId = selectedProposal?.activeRevisionId;

  const rememberPendingDraft = (
    proposal: Proposal,
    useDemoMode: boolean,
    documentUploaded: boolean,
  ) => {
    const pending = { proposal, useDemoMode, documentUploaded };
    pendingSubmissionRef.current = pending;
    setPendingSubmission(pending);
    if (dataDemoModeRef.current === useDemoMode) {
      setProposals((current) => [
        proposal,
        ...current.filter((item) => item.id !== proposal.id),
      ]);
    }
  };

  const loadData = useCallback(async (useDemoMode: boolean) => {
    const requestId = ++loadRequestId.current;
    try {
      setLoading(true);
      setError('');
      const data = await proposalService.getProposals({
        userEmail: user?.email,
        isCoordinator,
      }, useDemoMode);
      if (requestId === loadRequestId.current) {
        setProposals(data);
      }
    } catch (err) {
      if (requestId === loadRequestId.current) {
        setError(
          getApiErrorMessage(
            err,
            'No fue posible cargar las propuestas de investigación desde el backend.',
          ),
        );
      }
    } finally {
      if (requestId === loadRequestId.current) {
        setLoading(false);
      }
    }
  }, [user, isCoordinator]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      await Promise.resolve();
      if (active) {
        await loadData(dataDemoMode);
      }
    };
    void initialize();

    return () => {
      active = false;
      loadRequestId.current += 1;
    };
  }, [dataDemoMode, loadData]);

  useEffect(() => {
    const handleDemoModeChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ enabled: boolean }>;
      dataDemoModeRef.current = customEvent.detail.enabled;
      setProposals([]);
      setSelectedProposal(null);
      setProposalDocuments([]);
      setDocumentsError('');
      setDocumentsLoading(false);
      setDataDemoMode(customEvent.detail.enabled);
    };

    window.addEventListener('rf:demo-mode-changed', handleDemoModeChange);
    return () => {
      window.removeEventListener('rf:demo-mode-changed', handleDemoModeChange);
    };
  }, []);

  const openNewModal = () => {
    if (operationInProgress.current) return;
    setTitle('');
    setResearchArea(researchAreas[0]);
    setAbstract('');
    setCollaboratorsInput('');
    setBudget(150000);
    setDurationMonths(12);
    setDocumentFile(null);
    setDocumentUploadStatus('idle');
    setFormErrors({});
    setError('');
    setSuccess('');
    pendingSubmissionRef.current = null;
    setPendingSubmission(null);
    setShowModal(true);
  };

  const closeNewModal = () => {
    if (operationInProgress.current) return;
    setShowModal(false);
    pendingSubmissionRef.current = null;
    setPendingSubmission(null);
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!title.trim() || title.trim().length < 8) {
      errors.title = 'El título debe tener al menos 8 caracteres descriptivos.';
    }
    if (!abstract.trim() || abstract.trim().length < 25) {
      errors.abstract = 'El resumen ejecutivo debe contener al menos 25 caracteres.';
    }
    if (budget <= 0) {
      errors.budget = 'El presupuesto solicitado debe ser mayor a 0.';
    }
    if (durationMonths <= 0 || durationMonths > 36) {
      errors.durationMonths = 'La duración estimada debe estar entre 1 y 36 meses.';
    }
    if (documentFile) {
      if (
        !documentFile.name.toLowerCase().endsWith('.pdf')
        || (documentFile.type && documentFile.type !== 'application/pdf')
      ) {
        errors.file = 'Solo se admiten documentos en formato PDF.';
      } else if (documentFile.size > 15 * 1024 * 1024) {
        errors.file = 'El tamaño del documento no debe exceder 15 MB.';
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveProposal = async (action: 'draft' | 'submit') => {
    if (operationInProgress.current) return;
    const pending = pendingSubmissionRef.current;
    if (!validateForm()) return;

    operationInProgress.current = true;
    setIsSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const useDemoMode = pending?.useDemoMode ?? dataDemoModeRef.current;
      const payload: CreateProposalPayload = {
        title: title.trim(),
        description: abstract.trim(),
        abstract: abstract.trim(),
        category: researchArea,
        researchArea,
        collaborators: collaboratorsInput
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        budget: Number(budget),
        durationMonths: Number(durationMonths),
        documentFile,
      };

      if (action === 'draft') {
        let proposal = pending?.proposal;
        const documentAlreadyUploaded = pending?.documentUploaded ?? !documentFile;
        if (!proposal) {
          proposal = await proposalService.createProposal(payload, useDemoMode);
          rememberPendingDraft(proposal, useDemoMode, !documentFile);
        }

        if (documentFile && !documentAlreadyUploaded) {
          setDocumentUploadStatus('uploading');
          const uploadedDocument = await proposalService.uploadProposalDocument(
            proposal.id,
            proposal.activeRevisionId,
            documentFile,
            useDemoMode,
          );
          proposal = {
            ...proposal,
            ...(uploadedDocument
              ? { documents: [...(proposal.documents || []), uploadedDocument] }
              : {}),
            documentFileName: documentFile.name,
            documentFileSize: formatDocumentSize(documentFile.size),
          };
          rememberPendingDraft(proposal, useDemoMode, true);
          setDocumentUploadStatus('uploaded');
        }

        if (dataDemoModeRef.current !== useDemoMode) {
          void loadData(dataDemoModeRef.current);
        }
        setSuccess(
          documentFile
            ? 'Borrador y documento PDF guardados correctamente. Puedes enviarlo cuando esté listo.'
            : 'Borrador guardado correctamente. Puedes enviarlo cuando esté listo.',
        );
        setShowModal(false);
        pendingSubmissionRef.current = null;
        setPendingSubmission(null);
      } else {
        let result: {
          proposal: Proposal;
          useDemoMode: boolean;
          revision: Awaited<ReturnType<typeof proposalService.submitProposal>>;
        };
        if (pending) {
          let proposal = pending.proposal;
          if (documentFile && !pending.documentUploaded) {
            setDocumentUploadStatus('uploading');
            const uploadedDocument = await proposalService.uploadProposalDocument(
              proposal.id,
              proposal.activeRevisionId,
              documentFile,
              pending.useDemoMode,
            );
            proposal = {
              ...proposal,
              ...(uploadedDocument
                ? { documents: [...(proposal.documents || []), uploadedDocument] }
                : {}),
              documentFileName: documentFile.name,
              documentFileSize: formatDocumentSize(documentFile.size),
            };
            rememberPendingDraft(proposal, pending.useDemoMode, true);
            setDocumentUploadStatus('uploaded');
          }
          result = {
            proposal,
            useDemoMode: pending.useDemoMode,
            revision: await proposalService.submitProposal(
              proposal.id,
              proposal.activeRevisionId,
              pending.useDemoMode,
            ),
          };
        } else {
          setDocumentUploadStatus(documentFile ? 'uploading' : 'idle');
          const submitted = await proposalService.createAndSubmitProposal(
            payload,
            (proposal, mode, documentUploaded) => {
              if (documentUploaded && documentFile) {
                proposal.documentFileName = documentFile.name;
                proposal.documentFileSize = formatDocumentSize(documentFile.size);
              }
              rememberPendingDraft(proposal, mode, documentUploaded);
              if (documentFile) {
                setDocumentUploadStatus(documentUploaded ? 'uploaded' : 'uploading');
              }
            },
          );
          result = {
            proposal: pendingSubmissionRef.current?.proposal || submitted.proposal,
            useDemoMode: submitted.useDemoMode,
            revision: submitted.revision,
          };
        }

        pendingSubmissionRef.current = null;
        setPendingSubmission(null);
        if (dataDemoModeRef.current === result.useDemoMode) {
          setProposals((current) =>
            current.map((proposal) =>
              proposal.id === result.proposal.id
                ? {
                    ...proposal,
                    status: result.revision.status,
                    activeRevisionId: result.revision.id,
                    activeRevisionNumber: result.revision.revision_number,
                    revisions: proposal.revisions?.map((revision) =>
                      revision.id === result.revision.id ? result.revision : revision,
                    ),
                  }
                : proposal,
            ),
          );
        } else {
          void loadData(dataDemoModeRef.current);
        }
        setSuccess('La propuesta fue enviada para evaluación institucional.');
        setShowModal(false);
      }
    } catch (err) {
      if (documentFile && pendingSubmissionRef.current?.documentUploaded === false) {
        setDocumentUploadStatus('failed');
      }
      setError(
        getApiErrorMessage(
          err,
          pendingSubmissionRef.current?.documentUploaded === false
            ? 'El borrador ya existe, pero no se pudo cargar el PDF. Corrige o vuelve a seleccionar el archivo y reintenta; no se creará otra propuesta.'
            : pendingSubmissionRef.current
            ? 'El borrador se guardó, pero el backend no confirmó el envío. Reintenta el envío; no se creará otra propuesta.'
            : action === 'draft'
              ? 'No fue posible guardar el borrador en el servidor.'
              : 'No fue posible crear y enviar la propuesta al servidor.',
        ),
      );
    } finally {
      operationInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSubmitDraft = async (proposalId: string, revisionId?: string) => {
    if (operationInProgress.current) return;
    if (!window.confirm('¿Confirmas el envío de esta propuesta a evaluación institucional?')) {
      return;
    }
    operationInProgress.current = true;
    setIsSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const useDemoMode = dataDemoModeRef.current;
      const submittedRevision = await proposalService.submitProposal(
        proposalId,
        revisionId,
        useDemoMode,
      );
      if (dataDemoModeRef.current === useDemoMode) {
        setProposals((current) =>
          current.map((proposal) =>
            proposal.id === proposalId
              ? {
                  ...proposal,
                  status: submittedRevision.status,
                  activeRevisionId: submittedRevision.id,
                  activeRevisionNumber: submittedRevision.revision_number,
                  revisions: proposal.revisions?.map((revision) =>
                    revision.id === submittedRevision.id ? submittedRevision : revision,
                  ),
                }
              : proposal,
          ),
        );
      } else {
        void loadData(dataDemoModeRef.current);
      }
      setSuccess('La propuesta ha sido enviada formalmente al comité evaluador.');
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible enviar la propuesta. El backend no confirmó la operación.',
        ),
      );
    } finally {
      operationInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  const openProposalDetails = (proposal: Proposal) => {
    setProposalDocuments([]);
    setDocumentsError('');
    setDocumentsLoading(!dataDemoModeRef.current);
    setSelectedProposal(proposal);
  };

  const closeProposalDetails = () => {
    setSelectedProposal(null);
    setProposalDocuments([]);
    setDocumentsError('');
    setDocumentsLoading(false);
  };

  useEffect(() => {
    let active = true;
    if (!selectedProposalId || dataDemoMode) return;

    void proposalService.getProposalDocuments(
      selectedProposalId,
      selectedRevisionId,
      dataDemoMode,
    ).then((documents) => {
      if (active) setProposalDocuments(documents);
    }).catch((err) => {
      if (active) {
        setDocumentsError(
          getApiErrorMessage(err, 'No fue posible consultar los documentos de esta propuesta.'),
        );
      }
    }).finally(() => {
      if (active) setDocumentsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [selectedProposalId, selectedRevisionId, dataDemoMode]);

  const handleDownloadDocument = async (proposalDocument: ProposalDocument) => {
    setDownloadingDocumentId(proposalDocument.id);
    setDocumentsError('');
    try {
      await proposalService.downloadProposalDocument(proposalDocument);
    } catch (err) {
      setDocumentsError(
        getApiErrorMessage(err, 'No fue posible descargar el documento autorizado.'),
      );
    } finally {
      setDownloadingDocumentId(null);
    }
  };

  const filteredProposals = useMemo(() => {
    return proposals.filter((p) => {
      const matchSearch =
        p.title.toLowerCase().includes(search.toLowerCase()) ||
        p.code.toLowerCase().includes(search.toLowerCase()) ||
        p.researchArea.toLowerCase().includes(search.toLowerCase()) ||
        p.principalInvestigator.name.toLowerCase().includes(search.toLowerCase());

      const matchStatus = statusFilter === 'all' || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [proposals, search, statusFilter]);

  return (
    <div className="proposals-container">
      <div className="proposals-header">
        <div>
          <span className="eyebrow">CONVOCATORIA INSTITUCIONAL</span>
          <h1>Propuestas de Investigación</h1>
          <p className="proposals-subtitle">
            {isCoordinator
              ? 'Supervisión y control de propuestas técnicas en proceso de evaluación.'
              : 'Registro, borradores y seguimiento del estado de dictamen técnico.'}
          </p>
        </div>

        {isResearcher && (
          <button
            type="button"
            className="btn-action primary-submit"
            onClick={openNewModal}
            disabled={isSubmitting}
            style={{ padding: '10px 18px', fontSize: '13px' }}
          >
            + Nueva Propuesta
          </button>
        )}
      </div>

      {success && (
        <div className="alert-success" style={{ background: '#ecfdf5', color: '#065f46', padding: '12px 16px', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
          {success}
        </div>
      )}

      {error && (
        <div className="alert-error" style={{ background: '#fef2f2', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', border: '1px solid #fecaca' }}>
          {error}
        </div>
      )}

      {/* Stats Cards */}
      <div className="proposals-stats">
        <div className="prop-stat-card">
          <div className="prop-stat-label">Total Propuestas</div>
          <div className="prop-stat-val">{proposals.length}</div>
        </div>
        <div className="prop-stat-card">
          <div className="prop-stat-label">En Borrador</div>
          <div className="prop-stat-val">
            {proposals.filter((p) => p.status === 'draft').length}
          </div>
        </div>
        <div className="prop-stat-card">
          <div className="prop-stat-label">En Evaluación</div>
          <div className="prop-stat-val">
            {proposals.filter((p) => p.status === 'submitted' || p.status === 'in_review').length}
          </div>
        </div>
        <div className="prop-stat-card">
          <div className="prop-stat-label">Aprobadas</div>
          <div className="prop-stat-val">
            {proposals.filter((p) => p.status === 'approved').length}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="proposals-toolbar">
        <div className="search-input-wrap">
          <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Buscar por código, título, área o autor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">Todos los estados</option>
          <option value="draft">Borrador</option>
          <option value="submitted">Enviada</option>
          <option value="in_review">En revisión</option>
          <option value="approved">Aprobada</option>
          <option value="changes_requested">Ajustes requeridos</option>
          <option value="rejected">Rechazada</option>
        </select>
      </div>

      {/* Table */}
      <div className="table-card">
        {loading ? (
          <div className="empty-state">
            <p>Cargando propuestas registradas...</p>
          </div>
        ) : filteredProposals.length === 0 ? (
          <div className="empty-state">
            <h3>No se encontraron propuestas</h3>
            <p>Ajusta el filtro o registra una nueva propuesta técnica.</p>
          </div>
        ) : (
          <table className="proposals-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Título y Área</th>
                <th>Investigador Principal</th>
                <th>Presupuesto</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredProposals.map((prop) => {
                const statusMeta = statusLabels[prop.status] || {
                  label: prop.status,
                  class: 'draft',
                };
                return (
                  <tr key={prop.id}>
                    <td>
                      <strong>{prop.code}</strong>
                    </td>
                    <td className="proposal-title-cell">
                      <strong>{prop.title}</strong>
                      <small>{prop.researchArea}</small>
                    </td>
                    <td>{prop.principalInvestigator.name}</td>
                    <td>${prop.budget.toLocaleString('es-MX')} MXN</td>
                    <td>
                      <span className={`status-badge ${statusMeta.class}`}>
                        {statusMeta.label}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn-action"
                          onClick={() => openProposalDetails(prop)}
                        >
                          Ver detalle
                        </button>
                        {isResearcher && prop.status === 'draft' && (
                          <button
                            type="button"
                            className="btn-action primary-submit"
                            onClick={() => void handleSubmitDraft(prop.id, prop.activeRevisionId)}
                            disabled={isSubmitting}
                          >
                            {isSubmitting ? 'Enviando...' : 'Enviar'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal Creación */}
      {showModal && (
        <div className="modal-overlay" onClick={closeNewModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Registrar Nueva Propuesta Técnica</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={closeNewModal}
                disabled={isSubmitting}
              >
                ✕
              </button>
            </div>
            <fieldset
              className="modal-body"
              aria-label="Datos de la propuesta"
              disabled={isSubmitting || Boolean(pendingSubmission)}
            >
              <div className="form-group">
                <label>Título de la Propuesta *</label>
                <input
                  type="text"
                  placeholder="Ej. Modelos de Razonamiento Estructurado..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                {formErrors.title && (
                  <span style={{ color: '#dc2626', fontSize: '11px' }}>
                    {formErrors.title}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label>Línea / Área de Investigación *</label>
                <select
                  value={researchArea}
                  onChange={(e) => setResearchArea(e.target.value)}
                >
                  {researchAreas.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Resumen Ejecutivo / Objetivos Técnicos *</label>
                <textarea
                  placeholder="Describe la problemática, metodología, resultados esperados y contribución..."
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                />
                {formErrors.abstract && (
                  <span style={{ color: '#dc2626', fontSize: '11px' }}>
                    {formErrors.abstract}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label>Colaboradores (separados por coma)</label>
                <input
                  type="text"
                  placeholder="Ej. Ing. Carlos Méndez (Estudiante), Dra. Sofía Castillo"
                  value={collaboratorsInput}
                  onChange={(e) => setCollaboratorsInput(e.target.value)}
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Presupuesto Solicitado (MXN) *</label>
                  <input
                    type="number"
                    min="1000"
                    step="5000"
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                  />
                  {formErrors.budget && (
                    <span style={{ color: '#dc2626', fontSize: '11px' }}>
                      {formErrors.budget}
                    </span>
                  )}
                </div>

                <div className="form-group">
                  <label>Duración Estimada (Meses) *</label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(Number(e.target.value))}
                  />
                  {formErrors.durationMonths && (
                    <span style={{ color: '#dc2626', fontSize: '11px' }}>
                      {formErrors.durationMonths}
                    </span>
                  )}
                </div>
              </div>
            </fieldset>
            <div className="modal-body document-upload-body">
              <div className="form-group">
                <label>Documento Técnico Adjunto (PDF, máx. 15 MB)</label>
                <label className="file-upload-box">
                  <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <div>
                    {documentFile ? (
                      <strong>{documentFile.name} ({formatDocumentSize(documentFile.size)})</strong>
                    ) : (
                      <span>Haz clic para seleccionar el documento en PDF</span>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    disabled={isSubmitting || Boolean(pendingSubmission?.documentUploaded)}
                    onChange={(e) => {
                      setDocumentFile(e.target.files?.[0] || null);
                      setFormErrors((current) => ({ ...current, file: '' }));
                      setDocumentUploadStatus('idle');
                    }}
                  />
                </label>
                {formErrors.file && (
                  <span style={{ color: '#dc2626', fontSize: '11px' }}>
                    {formErrors.file}
                  </span>
                )}
                {documentUploadStatus === 'uploading' && (
                  <span className="document-upload-status" role="status">
                    Cargando PDF al servidor...
                  </span>
                )}
                {documentUploadStatus === 'uploaded' && documentFile && (
                  <span className="document-upload-status" role="status">
                    {pendingSubmission?.useDemoMode
                      ? 'PDF registrado localmente en modo demostración; no se envió al backend.'
                      : 'PDF cargado y asociado al borrador.'}
                  </span>
                )}
              </div>
            </div>
            {error && <p className="proposal-document-error" role="alert">{error}</p>}
            {pendingSubmission && (
              <p className="pending-submission-note" role="status">
                {pendingSubmission.documentUploaded
                  ? 'El borrador ya existe. Al reintentar se enviará ese mismo registro, sin crear otra propuesta.'
                  : 'El borrador ya existe. Al reintentar se asociará el PDF a la misma revisión, sin crear otra propuesta.'}
              </p>
            )}

            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={closeNewModal}
                disabled={isSubmitting}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-action"
                onClick={() => void handleSaveProposal('draft')}
                disabled={
                  isSubmitting
                  || Boolean(pendingSubmission?.documentUploaded)
                }
              >
                Guardar Borrador
              </button>
              <button
                type="button"
                className="btn-action primary-submit"
                onClick={() => void handleSaveProposal('submit')}
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? documentUploadStatus === 'uploading'
                    ? 'Cargando PDF...'
                    : pendingSubmission
                      ? 'Enviando...'
                      : 'Creando y enviando...'
                  : pendingSubmission
                    ? 'Reintentar envío'
                    : 'Enviar propuesta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detalle */}
      {selectedProposal && (
        <div className="modal-overlay" onClick={closeProposalDetails}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Detalle de Propuesta: {selectedProposal.code}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={closeProposalDetails}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div>
                <span className={`status-badge ${statusLabels[selectedProposal.status]?.class || 'draft'}`}>
                  {statusLabels[selectedProposal.status]?.label || selectedProposal.status}
                </span>
                <h3 style={{ margin: '10px 0 4px', color: '#101b2d' }}>
                  {selectedProposal.title}
                </h3>
                <small style={{ color: '#64748b' }}>
                  Área: {selectedProposal.researchArea}
                </small>
              </div>

              <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #edf2f7' }}>
                <strong style={{ display: 'block', fontSize: '12px', marginBottom: '4px', color: '#475569' }}>
                  RESUMEN TÉCNICO
                </strong>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6, color: '#1e293b' }}>
                  {selectedProposal.abstract}
                </p>
              </div>

              <div className="form-row-2">
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>INVESTIGADOR PRINCIPAL</span>
                  <strong>{selectedProposal.principalInvestigator.name}</strong>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>{selectedProposal.principalInvestigator.email}</div>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>PRESUPUESTO Y DURACIÓN</span>
                  <strong>${selectedProposal.budget.toLocaleString('es-MX')} MXN</strong>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>{selectedProposal.durationMonths} meses de ejecución</div>
                </div>
              </div>

              <div>
                <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>COLABORADORES REGISTRADOS</span>
                <p style={{ margin: '4px 0 0', fontSize: '13px' }}>
                  {selectedProposal.collaborators.length
                    ? selectedProposal.collaborators.join(', ')
                    : 'Ninguno registrado'}
                </p>
              </div>

              <div className="proposal-document-list">
                <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>DOCUMENTOS PDF</span>
                {documentsLoading && (
                  <p role="status">Consultando documentos autorizados...</p>
                )}
                {documentsError && (
                  <p className="proposal-document-error" role="alert">{documentsError}</p>
                )}
                {proposalDocuments.map((proposalDocument) => (
                  <div className="proposal-document-item" key={proposalDocument.id}>
                    <span>
                      📄 {proposalDocument.file_name} ({formatDocumentSize(proposalDocument.size)})
                    </span>
                    {!dataDemoMode && (
                      <button
                        type="button"
                        className="btn-action"
                        onClick={() => void handleDownloadDocument(proposalDocument)}
                        disabled={downloadingDocumentId === proposalDocument.id}
                      >
                        {downloadingDocumentId === proposalDocument.id ? 'Descargando...' : 'Descargar'}
                      </button>
                    )}
                  </div>
                ))}
                {!documentsLoading && !proposalDocuments.length && selectedProposal.documentFileName && (
                  <div className="proposal-document-item">
                    <span>
                      📄 {selectedProposal.documentFileName} ({selectedProposal.documentFileSize || 'PDF'})
                    </span>
                  </div>
                )}
                {!documentsLoading
                  && !proposalDocuments.length
                  && !selectedProposal.documentFileName
                  && !documentsError && (
                    <p>No hay documentos PDF asociados a esta revisión.</p>
                  )}
              </div>

              {/* Retroalimentación Institucional Oficial */}
              <ResearcherFeedbackView proposal={selectedProposal} />
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={closeProposalDetails}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
