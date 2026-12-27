import { Navigate, useSearchParams } from 'react-router-dom';
import { usePermissions } from '@/lib/usePermissions';
import { usePlan } from '@/lib/usePlan';
import { CapturePageBulkGroup } from './CapturePageBulkGroup';
import { CaptureSingleBinPage } from './CaptureSingleBinPage';
import { QuickCapture } from './QuickCapture';

export function CapturePage() {
  const [searchParams] = useSearchParams();
  const binId = searchParams.get('binId') ?? undefined;
  const { canCreateBin, isLoading } = usePermissions();
  const { isSelfHosted, isLocked, isLoading: planLoading } = usePlan();

  if (!binId && (searchParams.has('quick') || searchParams.has('batch'))) {
    if (isLoading || planLoading) return null;
    if (!canCreateBin || (!isSelfHosted && isLocked)) return <Navigate to="/scan" replace />;
    if (!searchParams.has('quick')) return <Navigate to="/capture?quick=1" replace />;
    return <QuickCapture />;
  }
  if (!binId) return <CapturePageBulkGroup />;
  return <CaptureSingleBinPage binId={binId} />;
}
