import { Mic } from 'lucide-react';

export function ChatActivity({
  activity,
  kind = 'audio',
  compact = false,
}: {
  activity: 'typing' | 'recording';
  kind?: 'audio' | 'video';
  compact?: boolean;
}) {
  const label = activity === 'typing' ? 'Typing' : `Recording ${kind === 'audio' ? 'voice' : 'video'}`;

  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-flex min-w-0 items-center gap-2 text-sm font-medium ${
        compact ? 'text-brand' : 'rounded-2xl bg-slate-100 px-3 py-2 text-slate-600 dark:bg-white/[0.07] dark:text-slate-300'
      }`}
    >
      {activity === 'typing' ? (
        <span aria-hidden="true" className="flex items-center gap-1">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="h-1.5 w-1.5 animate-typing-dot rounded-full bg-current motion-reduce:animate-none"
              style={{ animationDelay: `${dot * 0.15}s` }}
            />
          ))}
        </span>
      ) : (
        <>
          <Mic size={14} className="shrink-0 animate-pulse motion-reduce:animate-none" />
          <span className={`truncate ${compact ? 'text-xs' : ''}`}>{label}</span>
          <span aria-hidden="true" className="flex h-4 items-center gap-0.5">
            {[0, 1, 2, 3].map((bar) => (
              <span
                key={bar}
                className="w-0.5 animate-pulse rounded-full bg-current motion-reduce:animate-none"
                style={{
                  height: `${6 + ((bar * 7) % 8)}px`,
                  animationDelay: `${bar * 0.12}s`,
                }}
              />
            ))}
          </span>
        </>
      )}
    </span>
  );
}
