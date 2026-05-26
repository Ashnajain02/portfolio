import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import TopBar from './components/TopBar';
import Desktop from './components/Desktop';
import Dock from './components/Dock';
import FolderWindow from './components/FolderWindow';
import Splash from './components/Splash';
import ContextMenu from './components/ContextMenu';
import Notification from './components/Notification';
import MobileLanding from './components/MobileLanding';
import { useToastQueue } from './hooks/useToastQueue';
import { useViewportIsMobile } from './hooks/useViewportIsMobile';
import { PROFILE } from './data/siteConfig';

function Wallpaper() {
  return (
    <div className="wallpaper wallpaper--day">
      <div className="wallpaper-orb" />
      <div className="wallpaper-orb" />
      <div className="wallpaper-orb" />
      <div className="wallpaper-orb" />
      <div className="wallpaper-orb" />
      <div className="wallpaper-grid" />
    </div>
  );
}

const WELCOME_TIPS = [
  { title: 'Welcome!', message: 'Click on any folder to explore my projects.' },
  { title: 'Tip', message: 'Try right-clicking on the desktop!' },
  { title: 'Tip', message: 'Everything is draggable — move things around!' },
];

export default function App() {
  const isMobile = useViewportIsMobile();
  const [openFolder, setOpenFolder] = useState(null);
  const [folderOrigin, setFolderOrigin] = useState({ x: 0, y: 0 });
  const [showSplash, setShowSplash] = useState(true);
  const [contextMenu, setContextMenu] = useState(null);

  const toasts = useToastQueue();

  // Kick off the welcome-tip sequence once the splash has cleared.
  // (Skipped when isMobile since the desktop UI never renders.)
  useEffect(() => {
    if (isMobile) return;
    toasts.startSequenceWhen(!showSplash, WELCOME_TIPS);
  }, [showSplash, toasts, isMobile]);

  const handleFolderOpen = useCallback((folder, originRect) => {
    setFolderOrigin({
      x: originRect.x + originRect.width / 2,
      y: originRect.y + originRect.height / 2,
    });
    setOpenFolder(folder);
  }, []);

  const handleContextMenu = useCallback((e) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  const handleClick = useCallback(() => {
    setContextMenu((prev) => (prev ? null : prev));
  }, []);

  const handleContextAction = useCallback(
    (action) => {
      setContextMenu(null);
      if (action === 'about') {
        toasts.push({
          title: 'About',
          message: `Built with React + Framer Motion by ${PROFILE.name}`,
        });
      }
    },
    [toasts],
  );

  if (isMobile) return <MobileLanding />;

  return (
    <>
      <AnimatePresence>
        {showSplash && <Splash onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      <Wallpaper />

      <div className="app-container" onContextMenu={handleContextMenu} onClick={handleClick}>
        <TopBar />
        <Desktop onFolderOpen={handleFolderOpen} />
        <Dock />
      </div>

      <div className="notification-stack">
        <AnimatePresence>
          {toasts.toasts.map((toast) => (
            <Notification
              key={toast.id}
              title={toast.title}
              message={toast.message}
              onDismiss={() => toasts.dismiss(toast.id)}
            />
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {contextMenu && (
          <ContextMenu x={contextMenu.x} y={contextMenu.y} onAction={handleContextAction} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {openFolder && (
          <FolderWindow
            folder={openFolder}
            origin={folderOrigin}
            onClose={() => setOpenFolder(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
