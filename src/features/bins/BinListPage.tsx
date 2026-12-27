import {
  AlertTriangle,
  MapPin,
  PackageOpen,
  Plus,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Crossfade } from '@/components/ui/crossfade';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import type { SortDirection } from '@/components/ui/sort-header';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { setCommandDraft } from '@/features/ai/commandDraft';
import { setCommandSelectedBinIds } from '@/features/ai/commandSelectedBins';
import { useAreaList } from '@/features/areas/useAreas';
import { LocationSwitcher } from '@/features/layout/LocationSwitcher';
import { useLocationList } from '@/features/locations/useLocations';
import { useScanDialog } from '@/features/qrcode/ScanDialogContext';
import { useTagStyle } from '@/features/tags/useTagStyle';
import { TourLauncher } from '@/features/tour/TourLauncher';
import { getCommandInputRef } from '@/features/tour/TourProvider';
import { useAiEnabled } from '@/lib/aiToggle';
import { useAuth } from '@/lib/auth';
import { BulkActionBar } from '@/lib/bulk/BulkActionBar';
import { useBulkSelection } from '@/lib/bulk/useBulkSelection';
import { useTerminology } from '@/lib/terminology';
import { usePermissions } from '@/lib/usePermissions';
import { cn } from '@/lib/utils';
import { BackgroundAnalysisStatus } from './BackgroundAnalysisStatus';
import { BinCard } from './BinCard';
import { BinCompactCard } from './BinCompactCard';
import { BinGalleryCard } from './BinGalleryCard';
import { BinListDialogs } from './BinListDialogs';
import { BinListSkeleton } from './BinListSkeleton';
import { BinSearchBar } from './BinSearchBar';
import { BinTableView } from './BinTableView';
import { buildBinBulkActions } from './buildBinBulkActions';
import { DeleteBinDialog } from './DeleteBinDialog';
import { useGalleryReturn } from './galleryReturn';
import { SearchBarOverflowMenu } from './SearchBarOverflowMenu';
import { useBinCreateFromCapture } from './useBinCreateFromCapture';
import { useBinSearchParams } from './useBinSearchParams';
import { countActiveFilters, type SortOption, updateBin, useAllTags, usePaginatedBinList } from './useBins';
import { useBulkActions } from './useBulkActions';
import { useBulkDialogs } from './useBulkDialogs';
import { useColumnVisibility } from './useColumnVisibility';
import { useCustomFields } from './useCustomFields';
import { usePageSize } from './usePageSize';
import { useViewMode } from './useViewMode';

const UpgradeDialog = __EE__
  ? lazy(() => import('@/ee/UpgradeDialog').then(m => ({ default: m.UpgradeDialog })))
  : (() => null) as React.FC<Record<string, unknown>>;

export function BinListPage() {
  const t = useTerminology();
  const location = useLocation();
  const {
    search,
    setSearch,
    debouncedSearch,
    sort,
    setSort,
    sortDir,
    setSortDir,
    filters,
    setFilters,
    page,
    setPage,
    clearAll,
    searchFocusRequested,
  } = useBinSearchParams();

  const { createOpen, setCreateOpen, createInitialPhotos, createInitialGroups, onCreateInitialPhotosConsumed } =
    useBinCreateFromCapture();
  const [filterOpen, setFilterOpen] = useState(false);

  // Handle navigation state (ephemeral UI, not shareable)
  useEffect(() => {
    const state = location.state as { create?: boolean; resetGallery?: boolean } | null;
    if (state?.create) {
      setCreateOpen(true);
    }
    if (state?.resetGallery) {
      clearAll();
      window.scrollTo(0, 0);
    }
  }, [location.state, setCreateOpen, clearAll]);

  const home = location.pathname === '/';
  const { activeLocationId, setActiveLocationId } = useAuth();
  const { locations } = useLocationList();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pendingSearchFocusRef = useRef(false);
  useLayoutEffect(() => {
    if (searchFocusRequested) pendingSearchFocusRef.current = true;
    if (!pendingSearchFocusRef.current) return;
    if (activeLocationId && searchInputRef.current) {
      pendingSearchFocusRef.current = false;
      searchInputRef.current.focus();
    }
  }, [searchFocusRequested, activeLocationId]);
  const prevLocationRef = useRef(activeLocationId);
  useEffect(() => {
    if (prevLocationRef.current && activeLocationId && prevLocationRef.current !== activeLocationId) {
      clearAll();
    }
    prevLocationRef.current = activeLocationId;
  }, [activeLocationId, clearAll]);
  const { isAdmin, canWrite, canCreateBin } = usePermissions();
  const resetPage = useCallback(() => setPage(1), [setPage]);
  const { pageSize, setPageSize, pageSizeOptions } = usePageSize(resetPage);
  const result = usePaginatedBinList(debouncedSearch, sort, sortDir, filters, page, pageSize, setPage);
  const { isLoading, error } = result;
  const { bins, totalCount, returning } = useGalleryReturn(
    JSON.stringify([activeLocationId, debouncedSearch, sort, sortDir, filters, page, pageSize]),
    result.bins, result.totalCount, isLoading, error,
  );
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const allTags = useAllTags();
  const activeCount = countActiveFilters(filters);
  const { areas } = useAreaList(activeLocationId);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { openScanDialog } = useScanDialog();
  const { aiEnabled, aiGated } = useAiEnabled();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const handleAskAi = useCallback(() => {
    if (aiGated) {
      setUpgradeOpen(true);
      return;
    }
    const control = getCommandInputRef().current;
    if (!control) return;
    setCommandDraft(search);
    control.open();
  }, [aiGated, search]);
  const [saveViewOpen, setSaveViewOpen] = useState(false);
  const getTagStyle = useTagStyle();
  const { viewMode, setViewMode } = useViewMode();
  const Tile = viewMode === 'gallery' ? BinGalleryCard : BinCompactCard;
  const { fields: customFields } = useCustomFields(activeLocationId);
  const { visibility, toggleField, applicableFields, isVisible } = useColumnVisibility(
    viewMode,
    viewMode === 'table' ? customFields : undefined,
  );
  const customFieldLabels = useMemo(() => {
    if (!customFields?.length) return undefined;
    const map: Record<string, string> = {};
    for (const f of customFields) map[`cf_${f.id}`] = f.name;
    return map;
  }, [customFields]);
  const hasBadges = activeCount > 0 || !!filters.needsOrganizing;

  const bulk = useBulkDialogs();
  const { selectedIds, selectable, toggleSelect, clearSelection } = useBulkSelection({
    items: bins,
    resetDeps: [debouncedSearch, sort, sortDir, filters],
  });
  const { bulkDelete, bulkPinToggle, bulkDuplicate, pinLabel, isBusy } = useBulkActions(bins, selectedIds, clearSelection, showToast, t);

  const selectedBinIds = useMemo(() => selectedIds.size > 0 ? [...selectedIds] : undefined, [selectedIds]);
  useEffect(() => {
    setCommandSelectedBinIds(selectedBinIds);
    return () => setCommandSelectedBinIds(undefined);
  }, [selectedBinIds]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [copiedStyle, setCopiedStyle] = useState<{ icon: string; color: string; card_style: string } | null>(null);

  const handleCopyStyle = useCallback(() => {
    const [id] = selectedIds;
    const bin = bins.find((b) => b.id === id);
    if (!bin) return;
    setCopiedStyle({ icon: bin.icon, color: bin.color, card_style: bin.card_style });
    clearSelection();
    showToast({ message: 'Stil kopiert', variant: 'success' });
  }, [selectedIds, bins, clearSelection, showToast]);

  const handlePasteStyle = useCallback(async () => {
    if (!copiedStyle) return;
    const ids = [...selectedIds];
    await Promise.all(ids.map((id) => updateBin(id, { icon: copiedStyle.icon, color: copiedStyle.color, cardStyle: copiedStyle.card_style })));
    clearSelection();
    showToast({ message: `Stil auf ${ids.length} ${ids.length === 1 ? t.bin : t.bins} angewendet`, variant: 'success' });
  }, [copiedStyle, selectedIds, clearSelection, showToast, t]);

  const handleBinSortChange = useCallback((column: SortOption, direction: SortDirection) => {
    setSort(column);
    setSortDir(direction);
  }, [setSort, setSortDir]);

  const handleTagClick = useCallback((tag: string) => {
    setFilters((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags : [...prev.tags, tag],
    }));
  }, [setFilters]);

  return (
    <div className={cn('page-content max-w-none', returning && 'gallery-return')}>
      {/* Header */}
      <PageHeader
        title={home ? 'Meine Sachen' : t.Bins}
        actions={activeLocationId ? (
          <div className="row">
            <div className="flex items-center gap-1">
              {!home && <TourLauncher tourId="bulk-edit" />}
              <SearchBarOverflowMenu
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                applicableFields={applicableFields}
                visibility={visibility}
                onColumnToggle={toggleField}
                customFieldLabels={customFieldLabels}
              />
              <Tooltip content="QR-Code scannen" side="bottom">
                <Button
                  onClick={() => openScanDialog()}
                  size="icon"
                  variant="ghost"
                  className="hidden lg:inline-flex h-10 w-10 rounded-[var(--radius-sm)]"
                  aria-label="QR-Code scannen"
                >
                  <ScanLine className="h-5 w-5" />
                </Button>
              </Tooltip>
              {canWrite && (aiEnabled || aiGated) && (
                <Tooltip content={`${/Mac|iPhone|iPad/.test(navigator.userAgent) ? '\u2318' : 'Ctrl+'}J`} side="bottom">
                  <Button
                    onClick={handleAskAi}
                    variant="ghost"
                    size="sm"
                    className="hidden lg:inline-flex h-10 gap-1.5 rounded-[var(--radius-sm)] bg-[var(--ai-accent)]/10 dark:bg-[var(--ai-accent)]/20 text-[var(--ai-accent)] hover:bg-[var(--ai-accent)]/15 dark:hover:bg-[var(--ai-accent)]/28 active:bg-[var(--ai-accent)]/20 dark:active:bg-[var(--ai-accent)]/35 dark:border dark:border-[var(--ai-accent)]/25 ai-shimmer"
                    aria-label="KI fragen"
                  >
                    <Sparkles className="h-4 w-4" />
                    KI fragen
                  </Button>
                </Tooltip>
              )}
            </div>
            {canCreateBin && (
              <Tooltip content={`Neue ${t.bin}`} side="bottom">
                <Button
                  onClick={() => setCreateOpen(true)}
                  size="icon"
                  className="hidden lg:inline-flex h-10 w-10 rounded-[var(--radius-sm)]"
                  aria-label={`Neue ${t.bin}`}
                >
                  <Plus className="h-5 w-5" />
                </Button>
              </Tooltip>
            )}
          </div>
        ) : undefined}
      />

      {/* Search + Sort (only when a location is active) */}
      {home && locations.length > 1 && (
        <LocationSwitcher locations={locations} activeLocationId={activeLocationId} onLocationChange={setActiveLocationId} terminology={t} placement="below" />
      )}
      {activeLocationId && (
        <BinSearchBar
          inputRef={searchInputRef}
          search={search}
          setSearch={setSearch}
          filters={filters}
          setFilters={setFilters}
          clearAll={clearAll}
          areas={areas}
          getTagStyle={getTagStyle}
          activeCount={activeCount}
          hasBadges={hasBadges}
          onOpenFilter={() => setFilterOpen(true)}
          onAskAi={canWrite && (aiEnabled || aiGated) ? handleAskAi : undefined}
          t={t}
        />
      )}

      {/* No location selected prompt */}
      {home && activeLocationId && canWrite && <BackgroundAnalysisStatus locationId={activeLocationId} compact />}
      {!activeLocationId ? (
        <EmptyState
          icon={MapPin}
          title={`Kein ${t.location} ausgewählt`}
          subtitle={`Erstelle einen ${t.location} oder tritt einem bei, um ${t.bins} zu organisieren.`}
          variant="onboard"
        >
          <Button onClick={() => navigate('/locations')} className="mt-1">
            <MapPin className="h-4 w-4 mr-2" />
            {`${t.Locations} verwalten`}
          </Button>
        </EmptyState>
      ) : (
        <>
          {/* Bin views */}
          <Crossfade
            isLoading={isLoading && bins.length === 0}
            skeleton={<BinListSkeleton viewMode={viewMode} />}
          >
          {error ? (
              <EmptyState
                icon={AlertTriangle}
                title={`${t.Bins} konnten nicht geladen werden`}
                subtitle={error}
              />
          ) : bins.length === 0 ? (
            search || activeCount > 0 ? (
              <EmptyState
                icon={PackageOpen}
                title={`Keine ${t.bins} passen zu deinen Filtern`}
                variant="search"
              />
            ) : (
              <EmptyState
                icon={PackageOpen}
                title={`Noch keine ${t.bins}`}
                subtitle={`Erstelle zuerst eine ${t.bin}, um loszulegen.`}
                variant="onboard"
              >
                {canCreateBin && (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 text-[12px] text-[var(--text-tertiary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[10px] font-bold text-[var(--accent)]">1</span>
                        {t.Bin} erstellen
                      </span>
                      <span className="opacity-30">→</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[10px] font-bold text-[var(--accent)]">2</span>
                        Gegenstände hinzufügen
                      </span>
                      <span className="opacity-30">→</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[10px] font-bold text-[var(--accent)]">3</span>
                        QR drucken
                      </span>
                    </div>
                    <Button onClick={() => setCreateOpen(true)} className="mt-2">
                      <Plus className="h-4 w-4 mr-2" />
                      {`${t.Bin} erstellen`}
                    </Button>
                  </>
                )}
              </EmptyState>
            )
          ) : viewMode === 'compact' || viewMode === 'gallery' ? (
            <div data-tour="select-toggle" className={cn(selectable && "pb-16")}>
              <div className={cn("grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5", viewMode === 'gallery' ? 'gap-3 sm:gap-4' : 'gap-2')}>
                {bins.map((bin, index) => (
                  <div key={bin.id} className="animate-card-stagger" style={{ '--stagger-index': Math.min(index, 11) } as React.CSSProperties}>
                    <Tile
                      bin={bin}
                      index={index}
                      onTagClick={handleTagClick}
                      selectable={selectable}
                      selected={selectedIds.has(bin.id)}
                      onSelect={toggleSelect}
                      searchQuery={debouncedSearch}
                      sort={sort}
                      filters={filters}
                      isVisible={isVisible}
                    />
                  </div>
                ))}
              </div>
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalCount={totalCount} pageSize={pageSize} pageSizeOptions={pageSizeOptions} onPageSizeChange={setPageSize} itemLabel={t.bins} />
            </div>
          ) : viewMode === 'table' ? (
            <div data-tour="select-toggle" className={cn(selectable && "pb-16")}>
              <BinTableView
                bins={bins}
                sortColumn={sort}
                sortDirection={sortDir}
                onSortChange={handleBinSortChange}
                selectable={selectable}
                selectedIds={selectedIds}
                onSelect={toggleSelect}
                searchQuery={debouncedSearch}
                filters={filters}
                onTagClick={handleTagClick}
                isVisible={isVisible}
                customFields={customFields}
              />
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalCount={totalCount} pageSize={pageSize} pageSizeOptions={pageSizeOptions} onPageSizeChange={setPageSize} itemLabel={t.bins} />
            </div>
          ) : (
            <div data-tour="select-toggle" className={cn(selectable && "pb-16")}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {bins.map((bin, index) => (
                  <div key={bin.id} className="animate-card-stagger" style={{ '--stagger-index': Math.min(index, 11) } as React.CSSProperties}>
                    <BinCard
                      bin={bin}
                      index={index}
                      onTagClick={handleTagClick}
                      selectable={selectable}
                      selected={selectedIds.has(bin.id)}
                      onSelect={toggleSelect}
                      searchQuery={debouncedSearch}
                      sort={sort}
                      filters={filters}
                      isVisible={isVisible}
                    />
                  </div>
                ))}
              </div>
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalCount={totalCount} pageSize={pageSize} pageSizeOptions={pageSizeOptions} onPageSizeChange={setPageSize} itemLabel={t.bins} />
            </div>
          )}
          </Crossfade>
        </>
      )}

      <BinListDialogs
        createOpen={createOpen} setCreateOpen={setCreateOpen}
        createInitialPhotos={createInitialPhotos}
        createInitialGroups={createInitialGroups}
        onCreateInitialPhotosConsumed={onCreateInitialPhotosConsumed}
        filterOpen={filterOpen} setFilterOpen={setFilterOpen}
        saveViewOpen={saveViewOpen} setSaveViewOpen={setSaveViewOpen}
        allTags={allTags}
        areas={areas}
        filters={filters} setFilters={setFilters}
        sort={sort} setSort={setSort}
        sortDir={sortDir} setSortDir={setSortDir}
        search={search}
        bulk={bulk}
        selectedIds={selectedIds}
        clearSelection={clearSelection}
      />

      <DeleteBinDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        binName={`${selectedIds.size} ${selectedIds.size === 1 ? t.bin : t.bins}`}
        onConfirm={bulkDelete}
      />

      {selectable && canWrite && (
        <BulkActionBar
          selectedCount={selectedIds.size}
          onClear={clearSelection}
          isBusy={isBusy}
          actions={buildBinBulkActions({
            isAdmin,
            pinLabel,
            aiEnabled,
            aiGated,
            canCopyStyle: selectedIds.size === 1,
            canPasteStyle: copiedStyle !== null,
            showPrint: true,
            showReorganize: true,
            onTag: () => bulk.open('tag'),
            onMove: () => bulk.open('area'),
            onDelete: () => setBulkDeleteOpen(true),
            onAppearance: () => bulk.open('appearance'),
            onVisibility: () => bulk.open('visibility'),
            onMoveLocation: () => bulk.open('location'),
            onPin: bulkPinToggle,
            onDuplicate: bulkDuplicate,
            onCustomFields: () => bulk.open('customFields'),
            onCopyStyle: handleCopyStyle,
            onPasteStyle: handlePasteStyle,
            onAskAi: () => (aiGated ? setUpgradeOpen(true) : getCommandInputRef().current?.open()),
            onReorganize: () => navigate(`/reorganize?ids=${[...selectedIds].join(',')}`),
            onPrint: () => navigate(`/print?ids=${[...selectedIds].join(',')}`),
            terminology: t,
          })}
        />
      )}

      {__EE__ && (
        <Suspense fallback={null}>
          <UpgradeDialog
            open={upgradeOpen}
            onOpenChange={setUpgradeOpen}
            feature="KI-Funktionen"
            description="KI-Befehle, -Analysen und -Vorschläge sind im Pro-Tarif verfügbar."
          />
        </Suspense>
      )}
    </div>
  );
}
