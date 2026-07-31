import type { Category } from '@orbe/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Circle, Plus, Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Card, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { api } from '../lib/api';

interface CategoryForm {
  name: string;
  type: 'INCOME' | 'EXPENSE';
  color: string;
}

export function CategoriesPage() {
  const [creating, setCreating] = useState(false);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/categories'),
  });
  const { register, handleSubmit, reset } = useForm<CategoryForm>({
    defaultValues: { type: 'EXPENSE', color: '#6657d9' },
  });
  const create = useMutation({
    mutationFn: (data: CategoryForm) => api.post('/categories', data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      reset();
      setCreating(false);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/categories/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  });
  const expenses = query.data?.filter((category) => category.type === 'EXPENSE') ?? [];
  const incomes = query.data?.filter((category) => category.type === 'INCOME') ?? [];

  const group = (title: string, description: string, items: Category[], income = false) => (
    <Card className="category-group">
      <div className="card-heading">
        <div>
          <span className="eyebrow">{income ? 'Entradas' : 'Saídas'}</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <span className={`metric-icon ${income ? 'metric-icon--green' : 'metric-icon--coral'}`}>
          {income ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
        </span>
      </div>
      <div className="category-grid">
        {items.map((category) => (
          <div className="category-chip" key={category.id}>
            <i style={{ background: category.color ?? '#8b8c96' }}>
              <Circle size={14} fill="currentColor" />
            </i>
            <div>
              <strong>{category.name}</strong>
              <span>
                {category.parentCategoryId
                  ? 'Subcategoria'
                  : category.isDefault
                    ? 'Categoria padrão'
                    : 'Personalizada'}
              </span>
            </div>
            {!category.isDefault && (
              <button
                onClick={() => remove.mutate(category.id)}
                aria-label={`Excluir ${category.name}`}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
    </Card>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Organização"
        title="Categorias"
        description="Dê contexto aos lançamentos e entenda para onde seu dinheiro está indo."
        action={
          <Button onClick={() => setCreating(!creating)}>
            <Plus size={17} /> Nova categoria
          </Button>
        }
      />
      {create.error && <ErrorNotice message={create.error.message} />}
      {creating && (
        <Card className="inline-create">
          <form onSubmit={handleSubmit((data) => create.mutate(data))}>
            <label className="field">
              Nome
              <input
                autoFocus
                placeholder="Ex.: Educação"
                {...register('name', { required: true })}
              />
            </label>
            <label className="field">
              Tipo
              <select {...register('type')}>
                <option value="EXPENSE">Despesa</option>
                <option value="INCOME">Receita</option>
              </select>
            </label>
            <label className="field field--color">
              Cor
              <input type="color" {...register('color')} />
            </label>
            <div className="inline-create__actions">
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={create.isPending}>
                Criar categoria
              </Button>
            </div>
          </form>
        </Card>
      )}
      {query.isError && <ErrorNotice message="Não foi possível carregar as categorias." />}
      {query.isLoading ? (
        <div className="two-columns">
          <Skeleton className="large-card-skeleton" />
          <Skeleton className="large-card-skeleton" />
        </div>
      ) : query.data?.length ? (
        <div className="two-columns">
          {group('Despesas', 'Categorias usadas no controle dos gastos.', expenses)}
          {group('Receitas', 'Categorias que identificam suas entradas.', incomes, true)}
        </div>
      ) : (
        <EmptyState
          icon={<Tags size={28} />}
          title="Nenhuma categoria"
          description="Crie categorias para deixar seus relatórios mais úteis."
        />
      )}
    </div>
  );
}
