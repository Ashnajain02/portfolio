import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import TopBar from './components/TopBar';
import Desktop from './components/Desktop';
import Dock from './components/Dock';
import FolderWindow from './components/FolderWindow';
import Splash from './components/Splash';
import ContextMenu from './components/ContextMenu';
import Notification from './components/Notification';
import MobileHome from './components/MobileHome';
import { ChatProvider } from './hooks/useChat';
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

// Places where the browser's own menu is useful: copy, paste, open link.
const NATIVE_MENU_AREAS = 'input, a, .terminal-widget, .resume-viewer, .browser-widget';

function Site() {
  const isMobile = useViewportIsMobile();
  // Once shown, the desktop stays mounted (hidden) while the window is narrow,
  // so resizing doesn't throw away open windows.
  const [desktopShown, setDesktopShown] = useState(!isMobile);
  if (!isMobile && !desktopShown) setDesktopShown(true);
  const [openFolder, setOpenFolder] = useState(null);
  const [folderOrigin, setFolderOrigin] = useState({ x: 0, y: 0 });
  const [showSplash, setShowSplash] = useState(true);
  const [contextMenu, setContextMenu] = useState(null);

  const { toasts, push, dismiss, startSequenceWhen } = useToastQueue();

  // Kick off the welcome-tip sequence once the splash has cleared.
  // (Skipped when isMobile since the desktop UI never renders.)
  useEffect(() => {
    if (isMobile) return;
    startSequenceWhen(!showSplash, WELCOME_TIPS);
  }, [showSplash, startSequenceWhen, isMobile]);

  useEffect(() => {
    if (!contextMenu) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contextMenu]);

  const handleFolderOpen = useCallback((folder, originRect) => {
    setFolderOrigin({
      x: originRect.x + originRect.width / 2,
      y: originRect.y + originRect.height / 2,
    });
    setOpenFolder(folder);
  }, []);

  const closeFolder = useCallback(() => setOpenFolder(null), []);

  const handleContextMenu = useCallback((e) => {
    if (e.target.closest(NATIVE_MENU_AREAS)) {
      setContextMenu(null);
      return;
    }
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
        push({
          title: 'About',
          message: `Built with React + Framer Motion by ${PROFILE.name}`,
        });
      }
    },
    [push],
  );

  return (
    <>
      {isMobile && <MobileHome />}
      {desktopShown && (
        <div style={{ display: isMobile ? 'none' : 'contents' }}>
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
              {toasts.map((toast) => (
                <Notification
                  key={toast.id}
                  id={toast.id}
                  title={toast.title}
                  message={toast.message}
                  onDismiss={dismiss}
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
              <FolderWindow folder={openFolder} origin={folderOrigin} onClose={closeFolder} />
            )}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ChatProvider>
      <Site />
    </ChatProvider>
  );
}
