import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, EmptyState } from './ui';

describe('componentes acessíveis', () => {
  it('desabilita o botão durante o processamento', () => {
    render(<Button loading>Salvar</Button>);
    expect(screen.getByRole('button', { name: /salvar/i })).toBeDisabled();
  });

  it('apresenta estado vazio com título e descrição', () => {
    render(
      <EmptyState icon={<span />} title="Sem lançamentos" description="Cadastre o primeiro." />,
    );
    expect(screen.getByRole('heading', { name: 'Sem lançamentos' })).toBeInTheDocument();
  });
});
