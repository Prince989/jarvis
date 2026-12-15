import { useState, type ReactElement } from 'react';
import { useMeetingStream } from './api/use-meeting-stream.js';
import { AlertBanner } from './components/AlertBanner.js';
import { IcmInspector } from './components/IcmInspector.js';
import { MeetingRoom } from './components/MeetingRoom.js';
import { NewMeetingModal } from './components/NewMeetingModal.js';
import { SessionSidebar } from './components/SessionSidebar.js';
import { useWarRoom } from './war-room/use-war-room.js';

export function App(): ReactElement {
  const room = useWarRoom();
  const stream = useMeetingStream(room.sessionId, () => void room.refresh());
  const [tab, setTab] = useState<'meetings' | 'vault'>('meetings');
  const [composer, setComposer] = useState(false);

  return (
    <div className="app">
      <AlertBanner health={room.health} alerts={room.alerts} />
      <div className="shell">
        <div>
          <SessionSidebar
            tab={tab}
            sessions={room.sessions}
            selectedId={room.sessionId}
            onTab={setTab}
            onCreate={() => setComposer(true)}
            onSelect={(sessionId) => {
              setTab('meetings');
              room.select(sessionId);
            }}
          />
        </div>
        <main>
          {tab === 'vault' ? <IcmInspector /> : null}
          {tab === 'meetings' && room.session !== undefined ? (
            <MeetingRoom
              session={room.session}
              stream={stream}
              busy={room.busy}
              error={room.error}
              onSend={room.send}
              onRun={room.run}
              onFinalize={room.finalize}
            />
          ) : null}
          {tab === 'meetings' && room.session === undefined ? <p className="empty">Open a meeting or start a new one.</p> : null}
        </main>
      </div>
      {composer ? (
        <NewMeetingModal
          onClose={() => setComposer(false)}
          onCreate={async (request) => {
            if (await room.create(request)) {
              setComposer(false);
              setTab('meetings');
            }
          }}
        />
      ) : null}
    </div>
  );
}
