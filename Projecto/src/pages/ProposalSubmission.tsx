import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { proposalService, type CreateProposalPayload } from '../services/proposalService';
import type { Proposal, ProposalStatus } from '../types/proposals';
import { getApiErrorMessage } from '../utils/apiErrors';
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

export default function ProposalSubmission() {
  const { user, hasRole } = useAuth();
  const isCoordinator = hasRole('coordinator');
  const isResearcher = hasRole('researcher');

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal de creación / edición
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedProposal, setSelectedProposal] = useState<Proposal | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [researchArea, setResearchArea] = useState(researchAreas[0]);
  const [abstract, setAbstract] = useState('');
  const [collaboratorsInput, setCollaboratorsInput] = useState('');
  const [budget, setBudget] = useState(150000);
  const [durationMonths, setDurationMonths] = useState(12);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await proposalService.getProposals({
        userEmail: user?.email,
        isCoordinator,
      });
      setProposals(data);
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible cargar las propuestas de investigación desde el backend.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [user, isCoordinator]);

  useEffect(() => {
    let active = true;
    proposalService
      .getProposals({
        userEmail: user?.email,
        isCoordinator,
      })
      .then((data) => {
        if (active) setProposals(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            getApiErrorMessage(
              err,
              'No fue posible cargar las propuestas de investigación desde el backend.',
            ),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, isCoordinator]);

  const openNewModal = () => {
    setTitle('');
    setResearchArea(researchAreas[0]);
    setAbstract('');
    setCollaboratorsInput('');
    setBudget(150000);
    setDurationMonths(12);
    setDocumentFile(null);
    setFormErrors({});
    setShowModal(true);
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
      if (documentFile.type !== 'application/pdf' && !documentFile.name.endsWith('.pdf')) {
        errors.file = 'Solo se admiten documentos en formato PDF.';
      } else if (documentFile.size > 15 * 1024 * 1024) {
        errors.file = 'El tamaño del documento no debe exceder 15 MB.';
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveProposal = async (statusTarget: 'draft' | 'submitted') => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError('');

    try {
      const collaborators = collaboratorsInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const payload: CreateProposalPayload = {
        title: title.trim(),
        researchArea,
        abstract: abstract.trim(),
        collaborators,
        budget: Number(budget),
        durationMonths: Number(durationMonths),
        documentFile,
        status: statusTarget,
      };

      await proposalService.createProposal(payload, {
        id: user?.id || 'usr-current',
        name: user?.name || 'Investigador Principal',
        email: user?.email || 'investigador@universidad.edu.mx',
      });

      setSuccess(
        statusTarget === 'draft'
          ? 'Borrador guardado correctamente. Puedes editarlo antes de enviarlo.'
          : 'Propuesta enviada exitosamente para evaluación técnica institucional.',
      );
      setShowModal(false);
      void loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible registrar la propuesta técnica en el servidor.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitDraft = async (proposalId: string) => {
    if (!window.confirm('¿Confirmas el envío de esta propuesta a evaluación institucional?')) {
      return;
    }
    try {
      setError('');
      await proposalService.submitProposal(proposalId);
      setSuccess('La propuesta ha sido enviada formalmente al comité evaluador.');
      void loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible enviar la propuesta. El backend no confirmó la operación.',
        ),
      );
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
                          onClick={() => setSelectedProposal(prop)}
                        >
                          Ver detalle
                        </button>
                        {isResearcher && prop.status === 'draft' && (
                          <button
                            type="button"
                            className="btn-action primary-submit"
                            onClick={() => void handleSubmitDraft(prop.id)}
                          >
                            Enviar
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
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Registrar Nueva Propuesta Técnica</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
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
                      <strong>{documentFile.name} ({(documentFile.size / (1024 * 1024)).toFixed(2)} MB)</strong>
                    ) : (
                      <span>Haz clic para seleccionar el documento en PDF</span>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => setDocumentFile(e.target.files?.[0] || null)}
                  />
                </label>
                {formErrors.file && (
                  <span style={{ color: '#dc2626', fontSize: '11px' }}>
                    {formErrors.file}
                  </span>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setShowModal(false)}
                disabled={isSubmitting}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-action"
                onClick={() => void handleSaveProposal('draft')}
                disabled={isSubmitting}
              >
                Guardar Borrador
              </button>
              <button
                type="button"
                className="btn-action primary-submit"
                onClick={() => void handleSaveProposal('submitted')}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Enviando...' : 'Enviar a Evaluación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detalle */}
      {selectedProposal && (
        <div className="modal-overlay" onClick={() => setSelectedProposal(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Detalle de Propuesta: {selectedProposal.code}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedProposal(null)}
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

              {selectedProposal.documentFileName && (
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>DOCUMENTO AUTORIZADO</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 12px', background: '#f1f5f9', borderRadius: '6px', fontSize: '12px', marginTop: '4px' }}>
                    📄 {selectedProposal.documentFileName} ({selectedProposal.documentFileSize || 'PDF'})
                  </div>
                </div>
              )}

              {selectedProposal.feedbackNotes && selectedProposal.feedbackNotes.length > 0 && (
                <div style={{ borderTop: '1px solid #e7ebf1', paddingTop: '14px' }}>
                  <strong style={{ fontSize: '12px', color: '#101b2d', display: 'block', marginBottom: '8px' }}>
                    RETROALIMENTACIÓN INSTITUCIONAL
                  </strong>
                  {selectedProposal.feedbackNotes.map((note, idx) => (
                    <div key={idx} style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '12px', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#166534', marginBottom: '4px' }}>
                        <span>{note.author} ({note.role})</span>
                        <span>{note.date}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: '12px', color: '#14532d' }}>{note.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setSelectedProposal(null)}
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
