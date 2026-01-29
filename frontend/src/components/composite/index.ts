/**
 * Composite Components Index
 *
 * Export all composite/higher-level components
 */

// PageHeader
export { PageHeader } from './PageHeader'
export type { PageHeaderProps, StatItem as PageHeaderStatItem } from './PageHeader'

// SearchBar
export { SearchBar } from './SearchBar'
export type { SearchBarProps } from './SearchBar'

// ConfirmDialog
export { ConfirmDialog, DeleteConfirmDialog } from './ConfirmDialog'
export type { ConfirmDialogProps, DeleteConfirmDialogProps, ConfirmVariant } from './ConfirmDialog'

// ListPageLayout
export { ListPageLayout, ListPageToolbar, ListPageCard, ListPageSkeleton } from './ListPageLayout'
export type {
  ListPageLayoutProps,
  ListPageToolbarProps,
  ListPageCardProps,
  ListPageSkeletonProps,
  ViewMode,
  SortOption,
  SortOptionConfig,
  StatItem,
} from './ListPageLayout'
