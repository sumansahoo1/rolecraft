'use client';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PointsWorkPanel } from '@/components/points/PointsWorkPanel';
import { usePointsMaker } from '@/hooks/usePointsMaker';

export default function PointsPage() {
  const pointsMaker = usePointsMaker();

  return (
    <ErrorBoundary>
      <PointsWorkPanel pointsMaker={pointsMaker} />
    </ErrorBoundary>
  );
}
