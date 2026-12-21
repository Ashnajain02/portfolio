// ============================================================
// SITE CONFIG — Edit this file to update everything across the site.
// Name, links, projects, sticky notes — all in one place. The resume text is
// shared with the chatbot and lives in server/src/data/resumeContent.ts.
// ============================================================

import { BOOT } from '../animations';
import { RESUME_CONTENT } from '../../server/src/data/resumeContent';

export const PROFILE = {
  name: 'Ashna Jain',
  title: 'Software Engineer',
  email: 'ashnajain02@gmail.com',
  phone: '508-471-0784',
  github: 'https://github.com/ashnajain02',
  linkedin: 'https://www.linkedin.com/in/ashna-jain/',
  // This file should be placed in /public/resume.pdf for the download button
  resumeDownloadFile: '/resume.pdf',
};

export const SOURCE_CODE_URL = 'https://github.com/ashnajain02/portfolio';

export const DOCK_LINKS = {
  github: PROFILE.github,
  linkedin: PROFILE.linkedin,
  email: `mailto:${PROFILE.email}`,
};

// ============================================================
// BROWSER WIDGETS — Sites that open in a fake browser on the desktop
// Each needs: id, name, url, color (for folder icon)
// ============================================================
export const BROWSER_PROJECTS = [
  {
    id: 'echo',
    name: 'Echo',
    // The query avoids copies of the page that browsers cached while Echo still
    // refused to be embedded; those would keep showing up blank.
    url: 'https://www.echo-entries.com/?from=portfolio',
    color: 'sage',
    position: { x: 40, y: 50 },
  },
  {
    id: 'twix',
    name: 'Twix',
    url: 'https://twix-chat.vercel.app',
    color: 'terra',
    position: { x: 40, y: 160 },
  },
  {
    id: 'undercover-agents',
    name: 'Undercover Agents',
    url: 'https://undercover-agents.beehiiv.com/',
    color: 'warm',
    position: { x: 40, y: 270 },
  },
  {
    id: 'divvy',
    name: 'Divvy',
    url: 'https://div-vy.vercel.app/',
    color: 'plum',
    position: { x: 40, y: 380 },
  },
];

// ============================================================
// PHOTO GALLERY — Add/remove photos from /public/photos/
// ============================================================
export const PHOTOS = [
  { src: '/photos/1.jpg', label: 'Portrait' },
  { src: '/photos/2.jpg', label: 'City days' },
  { src: '/photos/3.jpg', label: 'The crew' },
  { src: '/photos/4.jpg', label: 'On stage' },
  { src: '/photos/5.jpg', label: 'Presenting' },
];

export const PHOTOS_FOLDER = {
  id: 'photos',
  name: 'Photos',
  color: 'rose',
  position: { x: 140, y: 160 },
};

// ============================================================
// STICKY NOTES — Fun facts on the desktop
// ============================================================
export const STICKY_NOTES = [
  {
    id: 'note-1',
    title: 'Did you know?',
    content: "There's a picture of me on the moon",
    color: 'yellow',
    style: { right: 30, top: 50, rotate: 3 },
    delay: BOOT.stickyNote[0],
  },
  {
    id: 'note-2',
    title: '15 years & counting',
    content: "I've been vegan for 15 years. Yes, I get enough protein.",
    color: 'pink',
    style: { right: 30, top: 210, rotate: -2 },
    delay: BOOT.stickyNote[1],
  },
  {
    id: 'note-3',
    title: 'Try this!',
    content: 'Click on Undercover Agents and see if you can solve some cool AI riddles.',
    color: 'green',
    style: { right: 210, top: 50, rotate: 1 },
    delay: BOOT.stickyNote[2],
  },
];

// ============================================================
// RESUME — Edit the text in server/src/data/resumeContent.ts, which the
// chatbot uses too. (Re-run `npm run seed` in server/ to update the chatbot.)
// ============================================================
const { education, experience, projects, awards, skills } = RESUME_CONTENT;

export const RESUME = {
  education: {
    school: education.school,
    degree: `${education.degree} (GPA: ${education.gpa})`,
    location: education.location,
  },
  experience: experience.filter((job) => !job.hideOnSite),
  projects,
  awards,
  skills: skills.technical.join(', '),
};
