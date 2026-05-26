import { useCallback, useState } from 'react';
import Terminal from './Terminal';
import StickyNote from './StickyNote';
import ResumeViewer from './ResumeViewer';
import BrowserWidget from './BrowserWidget';
import DesktopIcon from './DesktopIcon';
import { useWindowManager } from '../hooks/useWindowManager';
import { FOLDERS, STICKY_NOTES } from '../data/folders';
import { BROWSER_PROJECTS } from '../data/siteConfig';

// Hand-tuned layout positions for each browser widget when it opens.
// Length must be ≥ BROWSER_PROJECTS.length; extras are ignored.
const BROWSER_POSITIONS = [
  { left: 480, top: 50 },
  { left: 200, top: 310 },
  { left: 350, top: 180 },
  { left: 500, top: 280 },
  { left: 300, top: 100 },
];

// Stable z-index seed so initial render is deterministic.
const INITIAL_Z = { terminal: 10, resume: 11 };
BROWSER_PROJECTS.forEach((p, i) => {
  INITIAL_Z[p.id] = 12 + i;
});

// Open the terminal by default so first-time visitors see the chatbot
// without hunting for it. Mobile viewports never reach this component
// (the mobile gate in App.jsx renders MobileLanding instead).
const INITIAL_OPEN = { terminal: true };

export default function Desktop({ onFolderOpen }) {
  const wm = useWindowManager(INITIAL_Z, INITIAL_OPEN);
  const [clickedItems, setClickedItems] = useState({});

  const markClicked = useCallback((id) => {
    setClickedItems((prev) => ({ ...prev, [id]: true }));
  }, []);

  const handleFolderClick = useCallback(
    (folder, rect) => {
      const isBrowserProject = BROWSER_PROJECTS.some((p) => p.id === folder.id);
      if (isBrowserProject) {
        wm.open(folder.id);
        markClicked(folder.id);
      } else {
        markClicked(folder.id);
        onFolderOpen(folder, rect);
      }
    },
    [wm, markClicked, onFolderOpen],
  );

  const openWindow = useCallback(
    (id) => {
      wm.open(id);
      markClicked(id);
    },
    [wm, markClicked],
  );

  return (
    <div className="desktop-area">
      {FOLDERS.map((folder, i) => (
        <DesktopIcon
          key={folder.id}
          position={folder.position}
          index={i}
          clicked={!!clickedItems[folder.id]}
          className={`folder--${folder.color}`}
          label={folder.name}
          onClickAction={(rect) => handleFolderClick(folder, rect)}
        >
          <div className="folder-icon-graphic">
            <div className="folder-tab" />
            <div className="folder-body" />
          </div>
        </DesktopIcon>
      ))}

      <DesktopIcon
        position={{ x: 140, y: 50 }}
        index={FOLDERS.length}
        clicked={!!clickedItems.resume}
        label="Resume.pdf"
        onClickAction={() => openWindow('resume')}
      >
        <div className="pdf-icon-graphic">
          <div className="pdf-icon-page">
            <div className="pdf-icon-fold" />
            <div className="pdf-icon-lines">
              <div />
              <div />
              <div />
              <div />
            </div>
            <div className="pdf-icon-badge">PDF</div>
          </div>
        </div>
      </DesktopIcon>

      <DesktopIcon
        position={{ x: 140, y: 270 }}
        index={FOLDERS.length + 1}
        clicked={!!clickedItems.terminal}
        label="Terminal"
        onClickAction={() => openWindow('terminal')}
      >
        <div className="terminal-icon-graphic">
          <div className="terminal-icon-screen">
            <span className="terminal-icon-prompt">&gt;_</span>
          </div>
        </div>
      </DesktopIcon>

      <Terminal
        isOpen={wm.isOpen('terminal')}
        onClose={() => wm.close('terminal')}
        style={{ position: 'absolute', left: 280, top: 50 }}
        zIndex={wm.zIndexOf('terminal')}
        onFocus={() => wm.focus('terminal')}
      />

      {BROWSER_PROJECTS.map((project, i) => {
        const pos = BROWSER_POSITIONS[i] || BROWSER_POSITIONS[0];
        return (
          <BrowserWidget
            key={project.id}
            isOpen={wm.isOpen(project.id)}
            onClose={() => wm.close(project.id)}
            url={project.url}
            title={project.name}
            style={{ position: 'absolute', left: pos.left, top: pos.top }}
            zIndex={wm.zIndexOf(project.id)}
            onFocus={() => wm.focus(project.id)}
          />
        );
      })}

      <ResumeViewer
        isOpen={wm.isOpen('resume')}
        onClose={() => wm.close('resume')}
        style={{ position: 'absolute', right: 30, top: 310 }}
        zIndex={wm.zIndexOf('resume')}
        onFocus={() => wm.focus('resume')}
      />

      {STICKY_NOTES.map((note) => (
        <StickyNote
          key={note.id}
          title={note.title}
          content={note.content}
          color={note.color}
          style={note.style}
          delay={note.delay}
        />
      ))}
    </div>
  );
}
