'use client';

import type { PointsSettings } from '@/types';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { POINTS_VARIANT_LABELS } from '@/lib/points/constants';

interface Props {
  settings: PointsSettings;
  onChange: (patch: Partial<PointsSettings>) => void;
  disabled?: boolean;
}

const LENGTH_OPTIONS = [
  { value: '160', label: 'Concise (target 160)' },
  { value: '220', label: 'Standard (target 220)' },
  { value: '300', label: 'Detailed (target 300)' },
];

export function PointsSettingsBar({ settings, onChange, disabled }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="points-variant">Framing</Label>
          <Select
            value={settings.variant}
            onValueChange={(value) => onChange({ variant: value as PointsSettings['variant'] })}
            disabled={disabled}
          >
            <SelectTrigger id="points-variant" className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(POINTS_VARIANT_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="points-length">Length</Label>
          <Select
            value={String(settings.maxLength)}
            onValueChange={(value) => onChange({ maxLength: Number(value) })}
            disabled={disabled}
          >
            <SelectTrigger id="points-length" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LENGTH_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="accent-primary size-4"
            checked={settings.groupByTheme}
            onChange={(event) => onChange({ groupByTheme: event.target.checked })}
            disabled={disabled}
          />
          Group related tickets
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="accent-primary size-4"
            checked={settings.includeLowSignal}
            onChange={(event) => onChange({ includeLowSignal: event.target.checked })}
            disabled={disabled}
          />
          Include low-signal tickets
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="accent-primary size-4"
            checked={settings.bullets}
            onChange={(event) => onChange({ bullets: event.target.checked })}
            disabled={disabled}
          />
          Bullet prefix when copying
        </label>
      </div>
    </div>
  );
}
