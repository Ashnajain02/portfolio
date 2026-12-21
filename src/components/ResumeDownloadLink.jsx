import { PROFILE } from '../data/siteConfig';
import Icon from './Icon';

export default function ResumeDownloadLink() {
  return (
    <a
      href={PROFILE.resumeDownloadFile}
      download={`${PROFILE.name.replace(/\s+/g, '_')}_Resume.pdf`}
      className="resume-download-btn"
    >
      <Icon name="download" size={14} />
      Download
    </a>
  );
}
