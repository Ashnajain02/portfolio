interface ResumeExperience {
  title: string;
  company: string;
  date: string;
  /** Short version, shown in the website's resume window. */
  bullets?: string[];
  /** Fuller version, for the chatbot. */
  detail: string[];
  /** Known to the chatbot, but left off the website's resume. */
  hideOnSite?: boolean;
}

interface ResumeProject {
  title: string;
  url: string;
  date: string;
  bullets: string[];
  detail: string;
}

interface ResumeAward {
  title: string;
  subtitle: string;
  date: string;
  detail: string;
}

/**
 * The resume, for both the website (via src/data/siteConfig.js) and the
 * chatbot (via resume.ts, after `npm run seed`). Keep this file free of
 * imports: the website bundles it.
 */
export const RESUME_CONTENT = {
  name: 'Ashna Jain',
  contact: {
    linkedin: 'linkedin.com/in/ashna-jain',
    phone: '508-471-0784',
    email: 'ashnajain02@gmail.com',
    github: 'github.com/ashnajain02',
  },
  education: {
    school: 'University of Massachusetts Amherst',
    location: 'Amherst, MA',
    degree: 'Bachelor of Science in Computer Science - Commonwealth Honors College',
    gpa: '3.8',
  },
  experience: [
    {
      title: 'Software Engineer I',
      company: 'TJX Companies',
      date: 'Sept 2024 - Present',
      bullets: [
        'Working in a team of engineers to implement a new labor planning and budgeting software across all HomeGoods, Marshalls, and TJ Maxx stores worldwide',
        'Designed and implemented multi-step data integration pipelines across internal and vendor systems, handling inconsistent and incomplete data formats',
        'Diagnosed and resolved data discrepancies between legacy and new systems through large-scale Python/SQL analysis, improving data reliability',
        'Collaborated on system architecture and integration design, defining data contracts, transformation logic, and workflow orchestration',
        'Built frontend components in React and implemented secure routing and access control mechanisms for internal tools',
      ],
      detail: [
        'Working in a team of engineers to implement a new labor planning and budgeting software across all HomeGoods, Marshalls, and TJ Maxx stores worldwide; heavily involved in design decisions, including for the data inputs, update frequency, report generation, KPIs, and structure of delivery workflows pipelines.',
        'Designed and implemented multi-step data integration pipelines across internal and vendor systems, handling inconsistent and incomplete data formats.',
        'Diagnosed and resolved data discrepancies between legacy and new systems through large-scale Python/SQL analysis, improving data reliability.',
        'Collaborated on system architecture and integration design, defining data contracts, transformation logic, and workflow orchestration.',
        'Built frontend components in React and implemented secure routing and access control mechanisms for internal tools.',
      ],
    },
    {
      title: 'Software Engineer Intern',
      company: 'Elastiq',
      date: 'Dec 2023 - May 2024',
      bullets: [
        'Built a hybrid entity resolution web app with React & Node.js, reducing manual review time by 50%',
        'Trained neural networks, improving F1 scores on models by up to 30%',
        'Optimized database indexing for 50,000+ images using PostgreSQL and vector search, improving query speeds 3x',
      ],
      detail: [
        'Built a hybrid entity resolution web app with React & Node.js that helped combine and match duplicate customer records, reducing manual review time by 50%.',
        'Trained neural networks, improving F1 scores on models by up to 30% for tasks such as facial recognition and image based search.',
        'Optimized database indexing for 50,000+ images using PostgreSQL and vector search, improving query speeds 3x.',
        'Improved code quality across entire application through solving dozens of technical defects and refactoring.',
      ],
    },
    {
      title: 'Software Engineer Intern',
      company: 'TJX Companies',
      date: 'Jun 2023 - Aug 2023',
      bullets: [
        'Created infrastructure patch automations decreasing server downtime',
        'Developed Azure data dashboard for compliance, auditing and infrastructure visualization',
      ],
      detail: [
        'Created infrastructure patch automations decreasing server downtime.',
        'Developed Azure data dashboard for compliance, auditing and infrastructure visualization — increasing policy alignment significantly.',
      ],
    },
    {
      title: 'SAT Math Tutor',
      company: 'Freelance',
      hideOnSite: true,
      date: 'Sept 2018 - Present',
      detail: [
        'Privately tutored over 25 students in SAT, Algebra I and II, simplifying complex mathematical concepts significantly improving their test scores.',
      ],
    },
  ] satisfies ResumeExperience[] as ResumeExperience[],
  projects: [
    {
      title: 'About Ashna (Portfolio + AI Agent)',
      url: 'https://about-ashna-jain.vercel.app/',
      date: 'March 2026 - Present',
      bullets: [
        'Built a production-grade agentic AI system with multi-source RAG pipeline using pgvector',
        'Designed query planning layer using GPT-4o-mini for dynamic tool selection',
        'Implemented tool orchestration with live tools (Echo journal stats, per-day journal entries, GitHub) alongside semantic search',
        'Optimized performance through context window management, caching, and structured outputs',
      ],
      detail:
        'Built a production-grade agentic AI system integrating a multi-source RAG pipeline using vector embeddings (pgvector) over structured and unstructured personal data. Designed a query planning and routing layer using GPT-4o-mini to dynamically select between semantic retrieval, tool execution, and multi-step reasoning. Implemented a tool orchestration framework with live tools (Echo journal stats, per-day journal entries, GitHub) alongside semantic search, enabling cross-source reasoning and real-time data integration. Optimized system performance through context window management, caching, and structured outputs, improving response latency and reducing token usage.',
    },
    {
      title: 'Echo',
      url: 'https://www.echo-entries.com/',
      date: 'May 2025 - Present',
      bullets: [
        'Built a context-aware journaling platform enriching entries with weather and song data',
        'Developed web and mobile frontend and RESTful API endpoints on a Node.js backend',
      ],
      detail:
        'Built Echo, a context-aware journaling platform that enriches entries with stunning UI for weather and song data, creating a more immersive and memory-linked journaling experience. Developed web and mobile frontend and created supporting RESTful API endpoints on a Node.js backend.',
    },
  ] satisfies ResumeProject[],
  awards: [
    {
      title: 'Won 2nd Place SF Tech Week Hackathon',
      subtitle: "$20,000 Prize ('Shift Up')",
      date: 'Oct 2025',
      detail:
        'Part of a team of 3 that pitched a solution to help displaced workers combat job loss in the world of AI. Awarded $20,000 prize. Used intelligent prompting to develop a functional full-stack prototype with minimal errors.',
    },
  ] satisfies ResumeAward[],
  skills: {
    coursework: [
      'Data Structures and Algorithms',
      'Networking',
      'Search Engines',
      'Databases',
      'Artificial Intelligence',
      'Machine Learning',
      'Secure Distributed Systems',
    ],
    technical: [
      'Python',
      'Java',
      'JavaScript',
      'SQL',
      'TypeScript',
      'Node.js',
      'Express',
      'React',
      'PostgreSQL',
      'MongoDB',
      'Supabase',
      'GCP',
      'Azure',
      'pgvector',
      'Neon',
      'LLM Application Development',
      'RAG',
      'Tool Calling & Agent Orchestration',
      'Embeddings',
      'Semantic Search',
      'Context & Memory Systems',
    ],
  },
};
