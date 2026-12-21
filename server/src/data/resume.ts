import { createDocument, chunkText, extractKeywords } from './normalize.js';
import { RESUME_CONTENT as RESUME_DATA } from './resumeContent.js';
import type { DataDocument } from '../types/index.js';

/**
 * Converts resume data into normalized, chunk-friendly DataDocuments
 * ready for embedding and vector search.
 */
export function getResumeDocuments(): DataDocument[] {
  const docs: DataDocument[] = [];

  // Profile overview
  docs.push(
    createDocument(
      'resume',
      [
        `${RESUME_DATA.name} is a software engineer.`,
        `Contact: ${RESUME_DATA.contact.email}, ${RESUME_DATA.contact.phone}.`,
        `LinkedIn: ${RESUME_DATA.contact.linkedin}. GitHub: ${RESUME_DATA.contact.github}.`,
        `Education: ${RESUME_DATA.education.degree} at ${RESUME_DATA.education.school} (GPA: ${RESUME_DATA.education.gpa}).`,
      ].join(' '),
      {
        category: 'profile',
        title: 'Profile Overview',
        tags: ['contact', 'education', 'overview', 'email', 'phone', 'linkedin', 'github'],
        sourceRef: 'Resume > Profile Overview',
      },
    ),
  );

  // Education
  docs.push(
    createDocument(
      'resume',
      [
        `Education: ${RESUME_DATA.education.degree} at ${RESUME_DATA.education.school}, ${RESUME_DATA.education.location}.`,
        `GPA: ${RESUME_DATA.education.gpa}.`,
        `Ashna studied Computer Science at UMass Amherst in the Commonwealth Honors College.`,
      ].join(' '),
      {
        category: 'education',
        title: 'Education',
        tags: ['education', 'university', 'school', 'degree', 'computer science', 'umass', 'gpa'],
        sourceRef: 'Resume > Education',
      },
    ),
  );

  // Each experience entry. Resume dates ("Sept 2024 - Present") aren't ISO,
  // so they go in displayDate; timestamp is left undefined and resume entries
  // are not chronologically ordered by the temporal-search path.
  for (const exp of RESUME_DATA.experience) {
    const text = [`${exp.title} at ${exp.company} (${exp.date}).`, ...exp.detail].join(' ');

    const chunks = chunkText(text);
    for (const chunk of chunks) {
      docs.push(
        createDocument('resume', chunk, {
          category: 'experience',
          title: `${exp.title} - ${exp.company}`,
          tags: ['experience', 'work', exp.company.toLowerCase(), ...extractKeywords(chunk)],
          sourceRef: `Resume > Experience > ${exp.company} (${exp.date})`,
          displayDate: exp.date,
        }),
      );
    }
  }

  // Projects
  for (const proj of RESUME_DATA.projects) {
    const projText = [
      `Project: ${proj.title} (${proj.date}).`,
      proj.detail,
      `URL: ${proj.url}`,
    ].join(' ');
    docs.push(
      createDocument('resume', projText, {
        category: 'project',
        title: proj.title,
        tags: ['project', ...extractKeywords(projText)],
        sourceRef: `Resume > Projects > ${proj.title}`,
        url: proj.url,
        displayDate: proj.date,
      }),
    );
  }

  // Awards
  for (const award of RESUME_DATA.awards) {
    const awardText = `Award: ${award.title} - ${award.subtitle} (${award.date}). ${award.detail}`;
    docs.push(
      createDocument('resume', awardText, {
        category: 'award',
        title: award.title,
        tags: ['award', 'leadership', ...extractKeywords(awardText)],
        sourceRef: `Resume > Awards > ${award.title}`,
        displayDate: award.date,
      }),
    );
  }

  // Skills
  const skillsText = `Technical skills: ${RESUME_DATA.skills.technical.join(', ')}. Coursework: ${RESUME_DATA.skills.coursework.join(', ')}.`;
  docs.push(
    createDocument('resume', skillsText, {
      category: 'skills',
      title: 'Technical Skills',
      tags: ['skills', 'technical', ...RESUME_DATA.skills.technical.map((s) => s.toLowerCase())],
      sourceRef: 'Resume > Skills',
    }),
  );

  return docs;
}
