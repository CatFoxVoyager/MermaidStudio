import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBar } from '../StatusBar';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

describe('StatusBar footer links', () => {
  it('links the website user guide with an absolute URL in a new tab', () => {
    render(
      <StatusBar content="flowchart TD" lastSaved={null} renderTimeMs={null} isDirty={false} />
    );
    const docs = screen.getByRole('link', { name: 'status.docs' });
    expect(docs).toHaveAttribute('href', 'https://www.mermaidstudio.net/docs/');
    expect(docs).toHaveAttribute('target', '_blank');
    expect(docs).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('keeps the same-origin privacy link', () => {
    render(
      <StatusBar content="flowchart TD" lastSaved={null} renderTimeMs={null} isDirty={false} />
    );
    expect(screen.getByRole('link', { name: 'status.privacy' })).toHaveAttribute(
      'href',
      '/privacy'
    );
  });
});
