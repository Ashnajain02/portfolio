import { AnimatePresence, motion } from 'framer-motion';
import { useMobileApp } from '../hooks/useMobileApp';
import { DOCK_ITEMS } from '../data/dockItems';
import { BROWSER_PROJECTS, PHOTOS, PHOTOS_FOLDER, PROFILE, STICKY_NOTES } from '../data/siteConfig';
import BrowserFrame from './BrowserFrame';
import Icon from './Icon';
import { FolderGraphic, PdfGraphic } from './IconGraphics';
import MobileAppScreen from './MobileAppScreen';
import MobileChat from './MobileChat';
import ResumeDownloadLink from './ResumeDownloadLink';
import ResumePage from './ResumePage';

const CHAT_TITLE = `ask-${PROFILE.name.split(' ')[0].toLowerCase()}`;

function getApp(id) {
  if (id === 'chat') return { title: CHAT_TITLE, dark: true, content: <MobileChat /> };
  if (id === 'resume') {
    return {
      title: 'Resume',
      action: <ResumeDownloadLink />,
      content: (
        <div className="mobile-scroll mobile-resume">
          <ResumePage />
        </div>
      ),
    };
  }
  if (id === PHOTOS_FOLDER.id) {
    return {
      title: PHOTOS_FOLDER.name,
      content: (
        <div className="mobile-scroll mobile-photos">
          {PHOTOS.map((photo) => (
            <figure key={photo.src}>
              <img src={photo.src} alt="" />
              <figcaption>{photo.label}</figcaption>
            </figure>
          ))}
        </div>
      ),
    };
  }
  const project = BROWSER_PROJECTS.find((p) => p.id === id);
  if (!project) return null;
  return {
    title: project.name,
    content: (
      <div className="mobile-browser">
        <BrowserFrame url={project.url} title={project.name} />
      </div>
    ),
  };
}

function HomeIcon({ label, className = '', onOpen, children }) {
  return (
    <button type="button" className={`mobile-icon ${className}`} onClick={onOpen}>
      <span className="mobile-icon-graphic" aria-hidden="true">
        {children}
      </span>
      <span className="mobile-icon-label">{label}</span>
    </button>
  );
}

/** The site on a phone: a home screen whose apps open full screen. */
export default function MobileHome() {
  const { openApp, open, close, onClosed } = useMobileApp();
  const app = getApp(openApp);

  return (
    <>
      {/* React 18 only passes `inert` through as a string */}
      <div className="mobile-home" inert={app ? '' : undefined}>
        <div className="wallpaper wallpaper--day" aria-hidden="true">
          <div className="wallpaper-orb" />
          <div className="wallpaper-orb" />
          <div className="wallpaper-orb" />
        </div>

        <motion.main
          className="mobile-home-content"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <header>
            <h1 className="mobile-home-name">{PROFILE.name}</h1>
            <p className="mobile-home-title">{PROFILE.title}</p>
          </header>

          <button type="button" className="mobile-chat-card" onClick={() => open('chat')}>
            <span className="mobile-chat-card-title">{CHAT_TITLE}</span>
            <span className="terminal-response">
              Hey! I&apos;m an AI version of {PROFILE.name.split(' ')[0]}.
            </span>
            <span className="mobile-chat-card-prompt">
              <span className="terminal-prompt">~ $ </span>
              ask me anything
              <span className="terminal-cursor" />
            </span>
          </button>

          <nav className="mobile-icons" aria-label="Apps">
            {BROWSER_PROJECTS.map((project) => (
              <HomeIcon
                key={project.id}
                label={project.name}
                className={`folder--${project.color}`}
                onOpen={() => open(project.id)}
              >
                <FolderGraphic />
              </HomeIcon>
            ))}
            <HomeIcon
              label={PHOTOS_FOLDER.name}
              className={`folder--${PHOTOS_FOLDER.color}`}
              onOpen={() => open(PHOTOS_FOLDER.id)}
            >
              <FolderGraphic />
            </HomeIcon>
            <HomeIcon label="Resume" onOpen={() => open('resume')}>
              <PdfGraphic />
            </HomeIcon>
          </nav>

          <div className="mobile-notes">
            {STICKY_NOTES.map((note) => (
              <div key={note.id} className={`mobile-note sticky-note--${note.color}`}>
                <div className="sticky-note-title">{note.title}</div>
                {note.content}
              </div>
            ))}
          </div>
        </motion.main>

        <nav className="mobile-dock" aria-label="Contact">
          {DOCK_ITEMS.map((item) => (
            <a
              key={item.id}
              href={item.href}
              target={item.href.startsWith('mailto:') ? undefined : '_blank'}
              rel="noopener noreferrer"
              className={`dock-icon ${item.colorClass}`}
              aria-label={item.label}
            >
              <Icon name={item.iconName} size={item.iconSize} />
            </a>
          ))}
        </nav>
      </div>

      <AnimatePresence onExitComplete={onClosed}>
        {app && (
          <MobileAppScreen
            key={openApp}
            title={app.title}
            action={app.action}
            dark={app.dark}
            onClose={close}
          >
            {app.content}
          </MobileAppScreen>
        )}
      </AnimatePresence>
    </>
  );
}
