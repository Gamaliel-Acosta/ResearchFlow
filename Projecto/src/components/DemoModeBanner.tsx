import { useEffect, useState } from 'react';
import { isDemoModeEnabled, setDemoMode } from '../config/demoMode';
import './DemoModeBanner.css';

export default function DemoModeBanner() {
  const [demoActive, setDemoActive] = useState(isDemoModeEnabled());

  useEffect(() => {
    const handleModeChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ enabled: boolean }>;
      setDemoActive(customEvent.detail.enabled);
    };

    window.addEventListener('rf:demo-mode-changed', handleModeChange);
    return () => {
      window.removeEventListener('rf:demo-mode-changed', handleModeChange);
    };
  }, []);

  const toggleMode = () => {
    const nextState = !demoActive;
    setDemoMode(nextState);
  };

  return (
    <div className={`demo-mode-bar ${demoActive ? 'demo-active' : 'official-active'}`}>
      <div className="demo-mode-content">
        <div className="demo-mode-text">
          {demoActive ? (
            <>
              <span className="demo-pill danger">⚠️ MODO DEMOSTRACIÓN / DESARROLLO ACTIVO</span>
              <span>
                Algunos módulos pueden mostrar datos <strong>ficticios</strong> para pruebas.
                El Dashboard siempre consulta datos reales autorizados; los cambios en modo demo no persisten.
              </span>
            </>
          ) : (
            <>
              <span className="demo-pill official">🔒 MODO INSTITUCIONAL ESTRICTO</span>
              <span>
                Todas las operaciones se procesan directamente contra el backend de ResearchFlow.
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          className="demo-toggle-btn"
          onClick={toggleMode}
          title={
            demoActive
              ? 'Cambiar a modo institucional estricto (solo peticiones reales al backend)'
              : 'Habilitar modo demostración explícito para visualización de interfaces'
          }
        >
          {demoActive ? 'Volver a Modo Backend Real' : 'Activar Modo Demo'}
        </button>
      </div>
    </div>
  );
}
