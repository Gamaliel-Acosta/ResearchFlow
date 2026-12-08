import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ChatMessage from './ChatMessage';

describe('ChatMessage', () => {
  it('renders assistant Markdown while ignoring raw HTML', () => {
    const html = renderToStaticMarkup(
      <ChatMessage
        message={{
          id: 'assistant-message',
          role: 'assistant',
          content: '## Etapas\n\n1. **Delimita el tema**\n2. Analiza los resultados\n\n<img src=x onerror=alert(1)>',
        }}
        userInitial="A"
      />,
    );

    expect(html).toContain('<h2>Etapas</h2>');
    expect(html).toContain('<strong>Delimita el tema</strong>');
    expect(html).toContain('<ol>');
    expect(html).not.toContain('**');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('onerror');
  });

  it('keeps user messages as plain text', () => {
    const html = renderToStaticMarkup(
      <ChatMessage
        message={{
          id: 'user-message',
          role: 'user',
          content: '**texto sin formato**',
        }}
        userInitial="A"
      />,
    );

    expect(html).toContain('**texto sin formato**');
    expect(html).not.toContain('<strong>');
  });
});
