import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTerminology } from '@/lib/terminology';
import { relativeTime } from '@/lib/utils';
import { LimitStatItem, StatItem } from './AdminUserStatItems';
import type { AdminUserDetail } from './useAdminUsers';

interface AdminUserStatsCardProps {
  detail: AdminUserDetail;
}

export function AdminUserStatsCard({ detail }: AdminUserStatsCardProps) {
  const t = useTerminology();
  const createdAt = new Date(detail.createdAt);
  const accountAgeDays = Math.floor((Date.now() - createdAt.getTime()) / 86400000);
  const showLimits =
    detail.stats.binLimit !== null || detail.stats.storageLimit !== null || detail.stats.aiCreditsLimit > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Statistiken</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          <StatItem label="Zuletzt aktiv" value={relativeTime(detail.lastActiveAt)} />
          <StatItem label={t.Locations} value={detail.stats.locationCount} />
          <StatItem label={t.Bins} value={detail.stats.binCount} />
          <StatItem label="Gegenstände" value={detail.stats.itemCount} />
          <StatItem label="Fotos" value={detail.stats.photoCount} />
          <StatItem label="Speicher (MB)" value={detail.stats.photoStorageMb} />
          <StatItem label="Scans (30T)" value={detail.stats.scans30d} />
          <StatItem label="API-Schlüssel" value={detail.stats.apiKeyCount} />
          <StatItem label="API-Anfragen (7T)" value={detail.stats.apiRequests7d} />
          <StatItem label="Freigaben" value={detail.stats.shareCount} />
          <StatItem label={`Neue ${t.Bins} (7T)`} value={detail.stats.binsCreated7d} />
          <StatItem label="Kontodauer" value={`${accountAgeDays} T`} />
        </div>

        {showLimits && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3">
            <LimitStatItem label={`${t.Bins}-Nutzung`} used={detail.stats.binCount} limit={detail.stats.binLimit} />
            <LimitStatItem label="Speichernutzung" used={detail.stats.photoStorageMb} limit={detail.stats.storageLimit} unit="MB" />
            {detail.stats.aiCreditsLimit > 0 && (
              <LimitStatItem label="KI-Credits" used={detail.stats.aiCreditsUsed} limit={detail.stats.aiCreditsLimit} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
