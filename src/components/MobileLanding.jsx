import { motion } from 'framer-motion';
import { PROFILE, DOCK_LINKS } from '../data/siteConfig';
import Icon from './Icon';

/**
 * The desktop metaphor — draggable windows, dock, terminal — doesn't
 * work below ~900px. Rather than ship a broken miniature desktop,
 * mobile visitors get this clean, scannable landing with direct
 * contact and a note about the full experience.
 */
export default function MobileLanding() {
  return (
    <div className="mobile-landing">
      <div className="wallpaper wallpaper--day" aria-hidden="true">
        <div className="wallpaper-orb" />
        <div className="wallpaper-orb" />
        <div className="wallpaper-orb" />
      </div>

      <motion.main
        className="mobile-landing-card"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
      >
        <h1 className="mobile-landing-name">{PROFILE.name}</h1>
        <p className="mobile-landing-title">{PROFILE.title}</p>

        <p className="mobile-landing-blurb">
          I build full-stack products with a product-thinking lens — RAG pipelines, agentic systems,
          and the user-facing surfaces around them.
        </p>

        <div className="mobile-landing-links">
          <a
            href={DOCK_LINKS.github}
            target="_blank"
            rel="noopener noreferrer"
            className="mobile-landing-link"
          >
            <Icon name="github" size={18} />
            <span>GitHub</span>
          </a>
          <a
            href={DOCK_LINKS.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="mobile-landing-link"
          >
            <Icon name="linkedin" size={18} />
            <span>LinkedIn</span>
          </a>
          <a href={DOCK_LINKS.email} className="mobile-landing-link">
            <Icon name="email" size={18} />
            <span>Email</span>
          </a>
          <a
            href={PROFILE.resumeDownloadFile}
            download={`${PROFILE.name.replace(/\s+/g, '_')}_Resume.pdf`}
            className="mobile-landing-link"
          >
            <Icon name="download" size={18} />
            <span>Resume</span>
          </a>
        </div>

        <p className="mobile-landing-footer">
          The full interactive desktop — terminal chatbot, draggable windows, live project previews
          — is built for wider screens. Visit on a laptop or desktop browser to explore.
        </p>
      </motion.main>
    </div>
  );
}
