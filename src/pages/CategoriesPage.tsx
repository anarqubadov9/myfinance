
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Plus,
  Pencil,
  ArrowUp,
  ArrowDown,
  Archive,
  Trash2,
  Tags,
} from 'lucide-react';

import {
  Card,
  Button,
  PageHeader,
  IconButton,
  AppIcon,
  IconPicker,
  ColorPicker,
  Input,
  Select,
  Modal,
  Alert,
  Badge,
  EmptyState,
  LoadingState,
  ConfirmDialog,
} from '../components';

import {
  useLanguage,
  getCategoryName,
  getCategoryTypeName,
} from '../i18n';

import type {
  Category,
  CategoryType,
} from '../db/types';

import {
  getCategories,
  createCategory,
  updateCategory,
  moveCategory,
  archiveCategory,
  restoreCategory,
  deleteCategory,
} from '../services/categories';

interface CategoriesPageProps {
  onBack: () => void;
}

type Editor = 'create' | 'edit' | null;

type Action =
  | 'archive'
  | 'restore'
  | 'delete';

const categoryTypes: CategoryType[] = [
  'expense',
  'income',
  'savings',
  'investment',
];

export function CategoriesPage({
  onBack,
}: CategoriesPageProps) {
  const { t, language } = useLanguage();

  const [showArchived, setShowArchived] =
    useState(false);

  const [editor, setEditor] =
    useState<Editor>(null);

  const [selected, setSelected] =
    useState<Category>();

  const [action, setAction] =
    useState<Action>();

  const [actionCategory, setActionCategory] =
    useState<Category>();

  const [parentId, setParentId] =
    useState<string>();

  const [name, setName] = useState('');

  const [type, setType] =
    useState<CategoryType>('expense');

  const [color, setColor] =
    useState('#315C4C');

  const [icon, setIcon] = useState('tag');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');

  const categories = useLiveQuery(
    () => getCategories(true),
    [],
  );

  function openEditor(
    mode: Editor,
    category?: Category,
    parent?: Category,
  ) {
    setSelected(category);
    setParentId(
      parent?.id ?? category?.parentId,
    );
    setName(
      category
        ? getCategoryName(category, language)
        : '',
    );
    setType(
      parent?.type ??
      category?.type ??
      'expense',
    );
    setColor(
      category?.color ??
      parent?.color ??
      '#315C4C',
    );
    setIcon(
      category?.icon ??
      parent?.icon ??
      'tag',
    );
    setError('');
    setEditor(mode);
  }

  async function handleSave() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      if (editor === 'create') {
        await createCategory({
          name: name.trim(),
          type,
          parentId,
          color,
          icon,
        });
      }

      if (editor === 'edit' && selected) {
        const originalDisplayName =
          getCategoryName(selected, language);

        await updateCategory(selected.id, {
          name: name.trim() === originalDisplayName
            ? selected.name
            : name.trim(),
          color,
          icon,
        });
      }

      setEditor(null);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t('unexpectedError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(
    id: string,
    direction: 'up' | 'down',
  ) {
    if (busy) return;

    setBusy(true);
    setPageError('');

    try {
      await moveCategory(id, direction);
    } catch (reason) {
      setPageError(
        reason instanceof Error
          ? reason.message
          : t('unexpectedError'),
      );
    } finally {
      setBusy(false);
    }
  }

  function requestAction(
    newAction: Action,
    category: Category,
  ) {
    setAction(newAction);
    setActionCategory(category);
  }

  async function handleAction() {
    if (!actionCategory) return;

    if (action === 'archive') {
      await archiveCategory(actionCategory.id);
    }

    if (action === 'restore') {
      await restoreCategory(actionCategory.id);
    }

    if (action === 'delete') {
      await deleteCategory(actionCategory.id);
    }
  }

  function renderActions(category: Category) {
    return (
      <div className="mf-category-actions">
        <IconButton
          label={t('edit')}
          icon={<Pencil size={16} />}
          onClick={() => openEditor(
            'edit',
            category,
          )}
        />

        {!category.archived && (
          <>
            <IconButton
              label={t('moveUp')}
              icon={<ArrowUp size={16} />}
              disabled={busy}
              onClick={() => {
                void handleMove(category.id, 'up');
              }}
            />

            <IconButton
              label={t('moveDown')}
              icon={<ArrowDown size={16} />}
              disabled={busy}
              onClick={() => {
                void handleMove(category.id, 'down');
              }}
            />
          </>
        )}

        <IconButton
          label={
            category.archived
              ? t('restore')
              : t('archive')
          }
          icon={<Archive size={16} />}
          onClick={() => requestAction(
            category.archived
              ? 'restore'
              : 'archive',
            category,
          )}
        />

        <IconButton
          label={t('delete')}
          variant="danger"
          icon={<Trash2 size={16} />}
          onClick={() => requestAction(
            'delete',
            category,
          )}
        />
      </div>
    );
  }

  if (!categories) return <LoadingState />;

  const mainCategories = categories.filter(
    category =>
      !category.parentId &&
      (showArchived || !category.archived),
  );

  return (
    <>
      <PageHeader
        title={t('categories')}
        onBack={onBack}
        action={
          <IconButton
            label={t('addCategory')}
            variant="primary"
            icon={<Plus size={24} />}
            onClick={() => openEditor('create')}
          />
        }
      />

      <div className="mf-row-between">
        <h2 className="mf-section-title">
          {t('categories')}
        </h2>

        <Button
          size="small"
          variant={
            showArchived ? 'primary' : 'outline'
          }
          onClick={() => {
            setShowArchived(value => !value);
          }}
        >
          {t('archived')}
        </Button>
      </div>

      {pageError && (
        <Alert type="error">{pageError}</Alert>
      )}

      {mainCategories.length === 0 && (
        <Card>
          <EmptyState
            icon={<Tags size={28} />}
            actionLabel={t('addCategory')}
            onAction={() => openEditor('create')}
          />
        </Card>
      )}

      {categoryTypes.map(categoryType => {
        const group = mainCategories.filter(
          category =>
            category.type === categoryType,
        );

        if (group.length === 0) return null;

        return (
          <section
            key={categoryType}
            className="mf-stack"
          >
            <h2 className="mf-section-title">
              {getCategoryTypeName(
                categoryType,
                language,
              )}
            </h2>

            {group.map(category => {
              const children = categories.filter(
                item =>
                  item.parentId === category.id &&
                  (
                    showArchived ||
                    !item.archived
                  ),
              );

              return (
                <Card key={category.id}>
                  <div className="mf-stack">
                    <div className="mf-row">
                      <AppIcon
                        name={category.icon}
                        color={category.color}
                        boxed
                      />

                      <div className="mf-grow">
                        <strong>
                          {getCategoryName(
                            category,
                            language,
                          )}
                        </strong>
                      </div>

                      {category.archived && (
                        <Badge>{t('archived')}</Badge>
                      )}
                    </div>

                    {renderActions(category)}

                    {children.length > 0 && (
                      <div className="mf-subcategories">
                        {children.map(child => (
                          <div
                            key={child.id}
                            className="mf-subcategory"
                          >
                            <div className="mf-row">
                              <AppIcon
                                name={child.icon}
                                color={child.color}
                                size={17}
                              />

                              <span className="mf-grow">
                                {getCategoryName(
                                  child,
                                  language,
                                )}
                              </span>

                              {child.archived && (
                                <Badge>
                                  {t('archived')}
                                </Badge>
                              )}
                            </div>

                            {renderActions(child)}
                          </div>
                        ))}
                      </div>
                    )}

                    {!category.archived && (
                      <Button
                        variant="secondary"
                        size="small"
                        fullWidth
                        icon={<Plus size={17} />}
                        onClick={() => openEditor(
                          'create',
                          undefined,
                          category,
                        )}
                      >
                        {t('addSubcategory')}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </section>
        );
      })}

      <Modal
        open={editor !== null}
        title={
          editor === 'create'
            ? parentId
              ? t('addSubcategory')
              : t('addCategory')
            : parentId
              ? t('editSubcategory')
              : t('editCategory')
        }
        busy={busy}
        onClose={() => {
          if (!busy) setEditor(null);
        }}
        footer={
          <Button
            fullWidth
            loading={busy}
            onClick={() => void handleSave()}
          >
            {t('save')}
          </Button>
        }
      >
        <div className="mf-form">
          <Input
            label={t('categoryName')}
            value={name}
            onChange={event => {
              setName(event.target.value);
            }}
            required
          />

          {editor === 'create' && !parentId && (
            <Select
              label={t('categoryType')}
              value={type}
              options={categoryTypes.map(
                categoryType => ({
                  value: categoryType,
                  label: getCategoryTypeName(
                    categoryType,
                    language,
                  ),
                }),
              )}
              onChange={event => {
                setType(
                  event.target.value as CategoryType,
                );
              }}
            />
          )}

          <div className="mf-stack">
            <span>{t('color')}</span>

            <ColorPicker
              value={color}
              onChange={setColor}
              label={t('color')}
            />
          </div>

          <div className="mf-stack">
            <span>{t('icon')}</span>

            <IconPicker
              value={icon}
              color={color}
              onChange={setIcon}
              label={t('icon')}
            />
          </div>

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={action !== undefined}
        title={
          action === 'delete'
            ? t('delete')
            : action === 'restore'
              ? t('restore')
              : t('archive')
        }
        message={
          action === 'delete'
            ? t('confirmDelete')
            : action === 'restore'
              ? language === 'az'
                ? 'Kateqoriyanı bərpa etmək istəyirsən?'
                : 'Do you want to restore this category?'
              : t('confirmArchive')
        }
        danger={action === 'delete'}
        onClose={() => setAction(undefined)}
        onConfirm={handleAction}
      />
    </>
  );
}
