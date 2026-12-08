import type { AssistantStatus } from '../../types/ai';

const statusLabels: Record<AssistantStatus, string> = {
  disabled: 'IA deshabilitada',
  not_configured: 'Proveedor no configurado',
  configured: 'Configuración lista · conexión pendiente',
  provider_unsupported: 'Proveedor no disponible',
  connection_error: 'Error de comunicación',
};

interface AssistantStatusBadgeProps {
  status: AssistantStatus;
  detail?: string;
}

export default function AssistantStatusBadge({
  status,
  detail,
}: AssistantStatusBadgeProps) {
  return (
    <div className={`assistant-status ${status}`} role="status" aria-live="polite">
      <span className="assistant-status-indicator" aria-hidden="true" />
      <div>
        <strong>{statusLabels[status]}</strong>
        {detail && <span>{detail}</span>}
      </div>
    </div>
  );
}
