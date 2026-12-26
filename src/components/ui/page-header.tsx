import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  actions?: React.ReactNode;
  back?: boolean;
  /** Explicit back path — renders on all breakpoints (not just lg) */
  backTo?: string;
  className?: string;
}

export function PageHeader({ title, actions, back, backTo, className }: PageHeaderProps) {
  const navigate = useNavigate();

  return (
    <div className={cn('flex items-center gap-2', actions ? 'justify-between' : '', className)}>
      <div className="flex items-center gap-2 min-w-0">
        {backTo ? (
          <Tooltip content="Zurück" side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => navigate(backTo)}
              className="shrink-0"
              aria-label="Zurück"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          </Tooltip>
        ) : back && (
          <Tooltip content="Zurück" side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => navigate(-1)}
              className="hidden lg:inline-flex shrink-0"
              aria-label="Zurück"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          </Tooltip>
        )}
        <h1 className="font-heading text-[28px] lg:text-[34px] font-bold text-[var(--text-primary)] tracking-tight leading-none break-words">
          {title}
        </h1>
      </div>
      {actions}
    </div>
  );
}
