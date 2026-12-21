import { useState } from 'react';
import { toDisplayUrl } from '../data/displayUrl';

/**
 * The page itself. Mounted only while the window is open, so the loading state
 * starts fresh each time.
 */
export default function BrowserFrame({ url, title }) {
  const [loaded, setLoaded] = useState(false);
  const displayUrl = toDisplayUrl(url);

  return (
    <>
      <div className="browser-widget-viewport">
        {!loaded && (
          <div className="browser-widget-loading">
            <div className="browser-widget-spinner" />
            <span>Loading {displayUrl}...</span>
          </div>
        )}
        <iframe
          src={url}
          title={title}
          className="browser-widget-iframe"
          onLoad={() => setLoaded(true)}
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          style={{ opacity: loaded ? 1 : 0 }}
        />
      </div>
      {/* Browsers don't tell us when a site refuses to be embedded: it "loads"
          as a blank page. So always offer a way out. */}
      <div className="browser-widget-footer">
        Preview blank?{' '}
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open {title} in a new tab
        </a>
      </div>
    </>
  );
}
