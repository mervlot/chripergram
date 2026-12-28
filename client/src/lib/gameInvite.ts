const PREFIX = 'MURMUR_GAME_INVITE_V1:';

export interface GameInviteField {
  key: string;
  label: string;
  placeholder?: string;
  options?: string[];
}

export interface GameOption {
  id: string;
  label: string;
  fields: GameInviteField[];
}

const field = (key: string, label: string, placeholder?: string): GameInviteField => ({
  key,
  label,
  placeholder,
});
const selectField = (key: string, label: string, options: string[]): GameInviteField => ({
  key,
  label,
  options,
});

export const GAME_OPTIONS: GameOption[] = [
  {
    id: 'minecraft',
    label: 'Minecraft',
    fields: [
      selectField('edition', 'Edition', ['Java', 'Bedrock']),
      selectField('worldType', 'World type', ['Realm', 'Dedicated server', 'LAN']),
      field('serverAddress', 'Server address', 'Address or address:port'),
      field('realmCode', 'Realm invite code', 'Paste the code from the Realm invite'),
    ],
  },
  {
    id: 'codm',
    label: 'Call of Duty: Mobile',
    fields: [
      selectField('mode', 'Mode', ['Multiplayer', 'Battle Royale', 'Zombies']),
      selectField('matchType', 'Match type', ['Casual', 'Ranked', 'Private room']),
      field('playerId', 'Player UID', 'Your CODM UID (optional)'),
      field('lobbyCode', 'Room ID', 'Private room ID'),
      field('lobbyPassword', 'Room password', 'Private room password'),
    ],
  },
  {
    id: 'free-fire',
    label: 'Free Fire',
    fields: [
      selectField('mode', 'Mode', ['Battle Royale', 'Clash Squad', 'Lone Wolf']),
      selectField('matchType', 'Match type', ['Casual', 'Ranked', 'Custom room']),
      field('playerId', 'Player UID', 'Your Free Fire UID (optional)'),
      field('roomCode', 'Room ID', 'Custom room ID'),
      field('roomPassword', 'Room password', 'Custom room password'),
    ],
  },
  {
    id: 'blood-strike',
    label: 'Blood Strike',
    fields: [
      selectField('mode', 'Mode', ['Battle Royale', 'Squad Fight', 'Hot Zone']),
      selectField('region', 'Region', ['Africa', 'Asia', 'Europe', 'Latin America', 'North America']),
      field('playerId', 'Player ID', 'Your Blood Strike ID (optional)'),
      field('roomCode', 'Room code', 'Private room code'),
      field('roomPassword', 'Room password', 'Private room password'),
    ],
  },
  {
    id: 'pubg-mobile',
    label: 'PUBG Mobile',
    fields: [
      selectField('mode', 'Mode', ['Classic', 'Arena', 'Metro Royale']),
      field('map', 'Map', 'Erangel, Livik, Miramar...'),
      selectField('teamSize', 'Team size', ['Duo', 'Squad']),
      field('playerId', 'Player ID', 'Your PUBG Mobile ID (optional)'),
      field('roomId', 'Room ID', 'Custom room ID'),
      field('roomPassword', 'Room password', 'Custom room password'),
    ],
  },
];

export interface GameInvite {
  game: string;
  startsAt: string;
  note: string;
  details: Record<string, string>;
  inviteUrl?: string;
}

export function isSafeInviteUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !!url.hostname;
  } catch {
    return false;
  }
}

export function gameLabel(game: string): string {
  return GAME_OPTIONS.find((option) => option.id === game)?.label ?? game;
}

export function encodeGameInvite(invite: GameInvite): string {
  const details = Object.fromEntries(
    Object.entries(invite.details)
      .filter(([, value]) => typeof value === 'string' && value.trim())
      .map(([key, value]) => [key, value.trim().slice(0, 100)]),
  );
  const inviteUrl = invite.inviteUrl?.trim();

  return `${PREFIX}${JSON.stringify({
    game: invite.game.trim().slice(0, 60),
    startsAt: invite.startsAt.trim().slice(0, 80),
    note: invite.note.trim().slice(0, 240),
    details,
    ...(inviteUrl && isSafeInviteUrl(inviteUrl) ? { inviteUrl: inviteUrl.slice(0, 500) } : {}),
  })}`;
}

export function parseGameInvite(value: string | null | undefined): GameInvite | null {
  if (!value?.startsWith(PREFIX)) return null;
  try {
    const parsed = JSON.parse(value.slice(PREFIX.length)) as Partial<GameInvite> & { mode?: unknown };
    if (typeof parsed.game !== 'string' || !parsed.game.trim()) return null;
    const details =
      parsed.details && typeof parsed.details === 'object' && !Array.isArray(parsed.details)
        ? Object.fromEntries(
            Object.entries(parsed.details)
              .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
              .map(([key, detail]) => [key, detail.trim().slice(0, 100)])
              .filter(([, detail]) => detail),
          )
        : {};
    if (!Object.keys(details).length && typeof parsed.mode === 'string' && parsed.mode.trim()) {
      details.mode = parsed.mode.trim().slice(0, 100);
    }
    const inviteUrl =
      typeof parsed.inviteUrl === 'string' && isSafeInviteUrl(parsed.inviteUrl)
        ? parsed.inviteUrl.slice(0, 500)
        : undefined;
    return {
      game: parsed.game.trim(),
      startsAt: typeof parsed.startsAt === 'string' ? parsed.startsAt.trim() : '',
      note: typeof parsed.note === 'string' ? parsed.note.trim() : '',
      details,
      inviteUrl,
    };
  } catch {
    return null;
  }
}

import { parsePostShare, parseStoryReply } from './messageCards.ts';

export function messagePreview(value: string | null | undefined): string {
  const invite = parseGameInvite(value);
  if (invite) return `Game invite: ${invite.game}`;
  const storyReply = parseStoryReply(value);
  if (storyReply) return storyReply.text ? `Story reply: ${storyReply.text}` : 'Replied to a story';
  const postShare = parsePostShare(value);
  if (postShare) return `Shared @${postShare.authorUsername}'s post`;
  return value ?? '';
}
