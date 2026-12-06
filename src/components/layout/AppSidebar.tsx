'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Settings, FileText, FolderGit2, Wand2, CircleIcon, ListChecks } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const navItems = [
  {
    href: '/app/builder',
    label: 'Builder',
    icon: Wand2,
  },
  {
    href: '/app/resume',
    label: 'Master Resume',
    icon: FileText,
  },
  {
    href: '/app/github',
    label: 'GitHub Work',
    icon: FolderGit2,
  },
  {
    href: '/app/points',
    label: 'Resume Points',
    icon: ListChecks,
  },
  {
    href: '/app/settings',
    label: 'Settings',
    icon: Settings,
  },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="bg-background fixed inset-y-0 left-0 z-30 flex w-14 flex-col border-r">
      <Link href="/" className="flex h-14 items-center justify-center border-b">
        <CircleIcon className="text-primary size-5" />
      </Link>

      <nav className="flex flex-1 flex-col items-center gap-1 px-2 py-3">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Tooltip key={item.href}>
              <TooltipTrigger>
                <Link
                  href={item.href}
                  className={cn(
                    'flex size-9 items-center justify-center rounded-md transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <item.icon className="size-4" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>
    </aside>
  );
}
