import { PROFILE, RESUME } from '../data/siteConfig';

/** The resume itself, without a window around it. */
export default function ResumePage() {
  return (
    <div className="resume-pdf-page">
      <div className="resume-pdf-header">
        <h1>{PROFILE.name}</h1>
        <div className="resume-pdf-contact">
          <a href={PROFILE.linkedin} target="_blank" rel="noopener noreferrer">
            {PROFILE.linkedin.replace('https://www.', '').replace('https://', '')}
          </a>
          <span>{PROFILE.phone}</span>
          <a href={`mailto:${PROFILE.email}`}>{PROFILE.email}</a>
          <a href={PROFILE.github} target="_blank" rel="noopener noreferrer">
            {PROFILE.github.replace('https://', '')}
          </a>
        </div>
      </div>

      <div className="resume-pdf-section">
        <div className="resume-pdf-section-title">Education</div>
        <div className="resume-pdf-row">
          <div>
            <strong>{RESUME.education.school}</strong>
            <div className="resume-pdf-subtitle">{RESUME.education.degree}</div>
          </div>
          <div className="resume-pdf-date">{RESUME.education.location}</div>
        </div>
      </div>

      <div className="resume-pdf-section">
        <div className="resume-pdf-section-title">Experience</div>
        {RESUME.experience.map((exp, i) => (
          <div className="resume-pdf-entry" key={i}>
            <div className="resume-pdf-row">
              <div>
                <strong>{exp.title}</strong> - <em>{exp.company}</em>
              </div>
              <div className="resume-pdf-date">{exp.date}</div>
            </div>
            <ul>
              {exp.bullets.map((b, j) => (
                <li key={j}>{b}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="resume-pdf-section">
        <div className="resume-pdf-section-title">Projects</div>
        {RESUME.projects.map((proj, i) => (
          <div className="resume-pdf-entry" key={i}>
            <div className="resume-pdf-row">
              <div>
                <strong>{proj.title}</strong>
                {proj.url && (
                  <>
                    {' '}
                    -{' '}
                    <a href={proj.url} target="_blank" rel="noopener noreferrer">
                      {proj.url}
                    </a>
                  </>
                )}
              </div>
              <div className="resume-pdf-date">{proj.date}</div>
            </div>
            <ul>
              {proj.bullets.map((b, j) => (
                <li key={j}>{b}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="resume-pdf-section">
        <div className="resume-pdf-section-title">Leadership & Awards</div>
        {RESUME.awards.map((award, i) => (
          <div className="resume-pdf-entry" key={i}>
            <div className="resume-pdf-row">
              <div>
                <strong>{award.title}</strong> {award.subtitle && `- ${award.subtitle}`}
              </div>
              <div className="resume-pdf-date">{award.date}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="resume-pdf-section">
        <div className="resume-pdf-section-title">Coursework & Skills</div>
        <div className="resume-pdf-skills">
          <p>{RESUME.skills}</p>
        </div>
      </div>
    </div>
  );
}
