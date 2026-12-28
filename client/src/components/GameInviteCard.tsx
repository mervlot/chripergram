import { Clock3, ExternalLink, Gamepad2, Users } from 'lucide-react';
import { GAME_OPTIONS, gameLabel, type GameInvite } from '../lib/gameInvite';

interface Props {
  invite: GameInvite;
  mine: boolean;
  onJoin?: () => void;
}

export function GameInviteCard({ invite, mine, onJoin }: Props) {
  const game = GAME_OPTIONS.find((option) => option.id === invite.game);
  const details = Object.entries(invite.details).map(([key, value]) => ({
    label: game?.fields.find((field) => field.key === key)?.label ?? key,
    value,
  }));

  return (
    <div className={`w-[min(19rem,76vw)] rounded-2xl p-3 ${mine ? 'bg-white/12' : 'bg-slate-50 dark:bg-white/[0.06]'}`}>
      <div className="flex items-start gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${mine ? 'bg-white/15' : 'bg-brand/10 text-brand'}`}>
          <Gamepad2 size={22} />
        </span>
        <div className="min-w-0">
          <p className={`text-xs font-semibold uppercase ${mine ? 'text-white/70' : 'text-slate-500'}`}>Squad invite</p>
          <p className="break-words text-base font-semibold">{gameLabel(invite.game)}</p>
        </div>
      </div>

      <div className={`mt-3 space-y-1.5 text-sm ${mine ? 'text-white/85' : 'text-slate-600 dark:text-slate-300'}`}>
        {details.map((detail) => (
          <p key={detail.label} className="break-words">
            <span className="font-semibold">{detail.label}:</span> {detail.value}
          </p>
        ))}
        {invite.startsAt && (
          <p className="flex items-center gap-2">
            <Clock3 size={15} className="shrink-0" /> {invite.startsAt}
          </p>
        )}
        {invite.note && <p className="break-words pt-1">{invite.note}</p>}
      </div>

      {invite.inviteUrl && (
        <a
          href={invite.inviteUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-brand/30 px-3 text-sm font-semibold text-brand transition hover:bg-brand/10"
        >
          <ExternalLink size={16} /> Open game invite
        </a>
      )}
      {!mine && onJoin && (
        <button
          type="button"
          onClick={onJoin}
          className="mt-3 min-h-11 w-full rounded-xl bg-brand px-3 font-semibold text-white transition active:scale-[0.98]"
        >
          <Users size={16} className="mr-2 inline" /> I'm in
        </button>
      )}
    </div>
  );
}
