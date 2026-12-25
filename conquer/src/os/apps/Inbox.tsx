import { useEffect } from 'react';
import { useGame } from '@/store/game';
import { stamp } from '@/ui/format';

const DOT = { info: 'bg-type-2', money: 'bg-[#1f8a70]', good: 'bg-[#1f8a70]', bad: 'bg-[#c4431d]', news: 'bg-[#2b4bd8]' };
export function Inbox() {
  const messages = useGame((g) => g.game!.messages); const unread = messages.some((m) => !m.read);
  // Was im Postfach sichtbar ist, gilt nach zwei Sekunden als gelesen.
  useEffect(() => {
    if (!unread) return;
    const t = setTimeout(() => { const g = useGame.getState().game; if (g) useGame.setState({ game: { ...g, messages: g.messages.map((m) => (m.read ? m : { ...m, read: true })) } }); }, 2000);
    return () => clearTimeout(t);
  }, [unread]);
  return (
    <ul className="scroll m-0 h-full list-none divide-y divide-rule bg-sheet p-0">
      {messages.map((m) => (
        <li key={m.id} className="flex gap-3 px-5 py-3">
          <span className={`mt-2 size-2 shrink-0 rounded-full ${DOT[m.kind]} ${m.read ? 'opacity-35' : ''}`} />
          <div className="min-w-0"><div className={m.read ? 'font-medium' : 'font-bold'}>{m.title}</div><p className="text-sm text-type-2">{m.body}</p><div className="tnum mt-0.5 text-sm text-type-2">{stamp(m.t)}</div></div>
        </li>
      ))}
    </ul>
  );
}
