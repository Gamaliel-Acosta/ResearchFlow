import { useState } from 'react';

export default function ProposalSubmission() {
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    console.log('Enviando propuesta:', { title, file });
  };

  return (
    <div>
      <h2>Envío de Propuestas de Investigación</h2>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', maxWidth: '400px', gap: '15px' }}>
        <label>
          Título de la Propuesta:
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label>
          Documento Adjunto (PDF):
          <input type="file" accept=".pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
        </label>
        <button type="submit">Enviar Propuesta</button>
      </form>
    </div>
  );
}