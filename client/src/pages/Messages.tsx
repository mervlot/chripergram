import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../store/auth';
import { usePresence } from '../store/presence';
import { relativeTime } from '../lib/format';
import { PageHeader } from '../components/PageHeader';
import { Avatar } from '../components/Avatar';
import { Spinner } from '../components/Spinner';
import { ChatPanel } from './ChatPanel';
import { UserName } from '../components/UserName';
import type { Conversation } from '../types';
import { messagePreview } from '../lib/gameInvite';
import { useT } from '../lib/i18n';
import { ChatActivity } from '../components/chat/ChatActivity';

export function Messages() {
  const t = useT();
  const { id } = useParams();
  const me = useAuth((s) => s.user);
  const navigate = useNavigate();
  const online = usePresence((s) => s.online);
  const [activityFrom, setActivityFrom] = useState<
    Record<string, { type: 'typing' } | { type: 'recording'; kind: 'audio' | 'video' }>
  >({});
  const activityTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const { data: conversations, isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => (await api.get<{ conversations: Conversation[] }>('/conversations')).data.conversations,
    refetchOnMount: 'always',
    staleTime: 0,
  });

  const fromList = conversations?.find((c) => c.id === id);
  const { data: single } = useQuery({
    queryKey: ['conversation', id],
    queryFn: async () => (await api.get<{ conversation: Conversation }>(`/conversations/${id}`)).data.conversation,
    enabled: !!id && !fromList,
  });

  const active = fromList ?? single;

  useEffect(() => {
    if (conversations?.length) {
      usePresence.getState().request(conversations.map((c) => c.other.id));
    }
  }, [conversations]);

  // Live typing and recording previews in the conversation list.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const showActivity = (
      userId: string,
      activity: { type: 'typing' } | { type: 'recording'; kind: 'audio' | 'video' },
      duration: number,
    ) => {
      setActivityFrom((current) => ({ ...current, [userId]: activity }));
      clearTimeout(activityTimers.current[userId]);
      activityTimers.current[userId] = setTimeout(() => {
        setActivityFrom((current) => {
          const { [userId]: _gone, ...rest } = current;
          return rest;
        });
      }, duration);
    };
    const onTyping = (p: { fromUserId: string }) => {
      showActivity(p.fromUserId, { type: 'typing' }, 2500);
    };
    const onRecording = (p: { fromUserId: string; recording: boolean; kind: 'audio' | 'video' }) => {
      if (!p.recording) {
        clearTimeout(activityTimers.current[p.fromUserId]);
        setActivityFrom((current) => {
          const { [p.fromUserId]: _gone, ...rest } = current;
          return rest;
        });
        return;
      }
      showActivity(p.fromUserId, { type: 'recording', kind: p.kind }, 15000);
    };
    socket.on('dm:typing', onTyping);
    socket.on('dm:recording', onRecording);
    return () => {
      socket.off('dm:typing', onTyping);
      socket.off('dm:recording', onRecording);
      Object.values(activityTimers.current).forEach(clearTimeout);
    };
  }, []);

  const onlineFriends = (conversations ?? []).filter((c) => online[c.other.id]);

  return (
    <div className="grid h-[100dvh] min-h-0 min-w-0 grid-cols-1 overflow-hidden md:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.4fr)]">
      <div
        className={`min-h-0 min-w-0 overflow-y-auto border-r border-slate-200/80 mobile-content-pad dark:border-white/10 md:pb-0 ${
          id ? 'hidden md:block' : ''
        }`}
      >
        <PageHeader title={t('navMessages')} />

        {/* Online now: quick access to friends who are currently active. */}
        {onlineFriends.length > 0 && (
          <div className="scrollbar-none flex gap-3 overflow-x-auto border-b border-slate-200/60 px-4 py-3 dark:border-white/[0.06]">
            {onlineFriends.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate(`/messages/${c.id}`)}
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                className="flex w-14 shrink-0 animate-feed-enter flex-col items-center gap-1 transition active:scale-95"
              >
                <Avatar user={c.other} showPresence linkable={false} />
                <span className="w-full truncate text-center text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  {c.other.displayName}
                </span>
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <Spinner />
        ) : !conversations?.length ? (
          <p className="p-8 text-center text-slate-500 dark:text-slate-400">
            {t('noConversations')}
          </p>
        ) : (
          conversations.map((c) => {
            const activity = activityFrom[c.other.id];
            return (
            <Link
              key={c.id}
              to={`/messages/${c.id}`}
              aria-current={c.id === id ? 'page' : undefined}
              className={`conversation-row flex gap-3 px-4 py-3 transition duration-200 hover:bg-white/[0.035] ${
                c.id === id ? 'bg-white/[0.045]' : ''
              }`}
            >
              <Avatar user={c.other} linkable={false} showPresence />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <UserName user={c.other} className="max-w-full" compact />
                  {c.lastMessage && (
                    <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                      {relativeTime(c.lastMessage.createdAt)}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {activity ? (
                    <ChatActivity
                      activity={activity.type}
                      kind={activity.type === 'recording' ? activity.kind : undefined}
                      compact
                    />
                  ) : (
                    <p className="truncate text-sm text-slate-500 dark:text-slate-400">
                      {c.lastMessage
                        ? `${c.lastMessage.senderId === me?.id ? t('youPrefix') : ''}${
                            messagePreview(c.lastMessage.content) ||
                            (c.lastMessage.audioUrl
                              ? `🎤 ${t('voiceMessage')}`
                              : c.lastMessage.videoNoteUrl
                                ? `⭕ ${t('videoMessage')}`
                                : c.lastMessage.videoUrl
                                  ? '🎬 Video'
                                  : c.lastMessage.imageUrl
                                    ? t('photo')
                                    : '')
                          }`
                        : 'No messages yet'}
                    </p>
                  )}
                  {c.unread > 0 && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand ring-2 ring-white dark:ring-[#000000]" />}
                </div>
              </div>
            </Link>
            );
          })
        )}
      </div>

      <div className={`min-h-0 min-w-0 overflow-hidden ${id ? '' : 'hidden md:block'}`}>
        {active ? (
          <ChatPanel conversation={active} />
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400">
            {id ? <Spinner /> : t('selectConversation')}
          </div>
        )}
      </div>
    </div>
  );
}
