import { useState, type ReactElement } from 'react';
import { useMeetingStream } from './api/use-meeting-stream.js';
import { useProductFactoryStream } from './api/use-product-factory-stream.js';
import { AlertBanner } from './components/AlertBanner.js';
import { IcmInspector } from './components/IcmInspector.js';
import { MeetingRoom } from './components/MeetingRoom.js';
import { NewMeetingModal } from './components/NewMeetingModal.js';
import { SessionSidebar, type WarRoomTab } from './components/SessionSidebar.js';
import { NewProductModal } from './product-factory/NewProductModal.js';
import { ProductFactoryStage } from './product-factory/ProductFactoryStage.js';
import { useProductFactory } from './product-factory/use-product-factory.js';
import { useWarRoom } from './war-room/use-war-room.js';

export function App(): ReactElement {
  const room = useWarRoom();
  const stream = useMeetingStream(room.sessionId, () => void room.refresh());
  const factory = useProductFactory(() => void room.refresh());
  const productStream = useProductFactoryStream(factory.projectId, () => void factory.refresh());
  const [tab, setTab] = useState<WarRoomTab>('meetings');
  const [composer, setComposer] = useState(false);
  const [productComposer, setProductComposer] = useState(false);

  return (
    <div className="app">
      <AlertBanner health={room.health} alerts={room.alerts} />
      <div className="shell">
        <div>
          <SessionSidebar
            tab={tab}
            sessions={room.sessions}
            runs={factory.runs}
            selectedId={room.sessionId}
            selectedProjectId={factory.projectId}
            onTab={setTab}
            onCreate={() => setComposer(true)}
            onCreateProduct={() => setProductComposer(true)}
            onSelect={(sessionId) => {
              setTab('meetings');
              room.select(sessionId);
            }}
            onSelectProduct={(projectId) => {
              setTab('factory');
              factory.select(projectId);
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
          {tab === 'factory' && factory.run !== undefined ? (
            <ProductFactoryStage
              run={factory.run}
              stream={productStream}
              busy={factory.busy}
              error={factory.error}
              onStart={() => void factory.execute()}
            />
          ) : null}
          {tab === 'factory' && factory.run === undefined ? <p className="empty">Open a product or start a new one.</p> : null}
        </main>
      </div>
      {composer ? (
        <NewMeetingModal
          serverError={room.error}
          busy={room.busy}
          onClose={() => setComposer(false)}
          onCreate={async (request) => {
            if (await room.create(request)) {
              setComposer(false);
              setTab('meetings');
            }
          }}
        />
      ) : null}
      {productComposer ? (
        <NewProductModal
          serverError={factory.error}
          busy={factory.busy}
          onClose={() => setProductComposer(false)}
          onCreate={async (request) => {
            if (await factory.create(request)) {
              setProductComposer(false);
              setTab('factory');
            }
          }}
        />
      ) : null}
    </div>
  );
}
