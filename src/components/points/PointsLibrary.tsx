'use client';

import { useState } from 'react';
import { Bookmark, Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SavedPointSet } from '@/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';

interface Props {
  library: SavedPointSet[];
  canSave: boolean;
  onSave: (name: string) => boolean;
  onDelete: (id: string) => void;
  onLoad: (id: string) => boolean;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function PointsLibrary({ library, canSave, onSave, onDelete, onLoad }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  const handleSave = () => {
    if (!onSave(name)) {
      toast.error('Generate at least one point before saving');
      return;
    }
    setName('');
    toast.success('Points saved');
  };

  const handleLoad = (id: string) => {
    if (onLoad(id)) {
      toast.success('Points loaded');
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Bookmark className="size-4" />
        Saved points
        {library.length > 0 && <span className="text-muted-foreground">({library.length})</span>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saved point sets</DialogTitle>
          <DialogDescription>
            Saved in this browser only. Loading a set replaces the current points.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name this set (for example: Payments role)"
              maxLength={80}
            />
            <Button onClick={handleSave} disabled={!canSave}>
              Save current
            </Button>
          </div>
          {!canSave && (
            <p className="text-muted-foreground text-xs">
              Generate points first, then save this set.
            </p>
          )}
        </div>

        <Separator />

        {library.length === 0 ? (
          <p className="text-muted-foreground py-4 text-sm">No saved point sets yet.</p>
        ) : (
          <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {library.map((set) => (
              <li
                key={set.id}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{set.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {set.points.length} points · {formatDate(set.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="sm" onClick={() => handleLoad(set.id)}>
                    <Download className="size-3.5" />
                    Load
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Delete "${set.name}"?`)) onDelete(set.id);
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
