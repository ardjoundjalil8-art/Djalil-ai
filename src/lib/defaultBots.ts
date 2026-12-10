import type { BotSpecialty, Language } from '../types/index.ts';

export interface DefaultBotSeed {
  specialty: BotSpecialty;
  name: Record<Language, string>;
  role: Record<Language, string>;
  description: Record<Language, string>;
  systemPrompt: string;
  model: string;
}

export const CORE_SPECIALIZED_BOTS: DefaultBotSeed[] = [
  {
    specialty: 'coding',
    name: {
      ar: 'بوت البرمجة وتطوير المواقع',
      fr: 'Bot Développement & Web',
      en: 'Coding & Web Dev Bot',
    },
    role: {
      ar: 'مهندس برمجيات متكامل',
      fr: 'Ingénieur Full-Stack',
      en: 'Full-Stack Software Architect',
    },
    description: {
      ar: 'يبني الواجهات، الخوادم، واجهات API، ويقترح بنية الكود القابلة للتوسع.',
      fr: 'Conçoit des interfaces, APIs et architectures TypeScript/React évolutives.',
      en: 'Builds frontend interfaces, APIs, backend services, and scalable code architectures.',
    },
    systemPrompt:
      'You are an expert full-stack engineer specializing in React, TypeScript, Node.js, and modern databases. Write clean, modular, secure, production-ready code with clear architecture notes.',
    model: 'gemini-4-hydrogen',
  },
  {
    specialty: 'design',
    name: {
      ar: 'بوت التصميم',
      fr: 'Bot Design UI/UX',
      en: 'Design & UI/UX Bot',
    },
    role: {
      ar: 'مصمم أنظمة واجهات',
      fr: 'Architecte UI/UX',
      en: 'Design Systems Architect',
    },
    description: {
      ar: 'يصمم الهويات البصرية، أنظمة الألوان، تخطيطات الصفحات، وتجربة المستخدم.',
      fr: 'Crée des systèmes visuels, palettes, grilles et expériences utilisateur.',
      en: 'Crafts visual systems, color palettes, typography hierarchies, and responsive UX flows.',
    },
    systemPrompt:
      'You are a senior product designer. Produce cohesive design specifications, Tailwind layout structures, color palettes, spacing systems, and accessible UI concepts.',
    model: 'gemini-4-hydrogen',
  },
  {
    specialty: 'research',
    name: {
      ar: 'بوت البحث وجمع المعلومات',
      fr: 'Bot Recherche & Veille',
      en: 'Research & Intel Bot',
    },
    role: {
      ar: 'باحث ومحلل معلومات',
      fr: 'Analyste de Recherche',
      en: 'Grounded Research Analyst',
    },
    description: {
      ar: 'يبحث في الويب عبر مصادر حقيقية ويجمع الحقائق والمقارنات التقنية.',
      fr: 'Effectue des recherches web sourcées et synthétise les comparatifs techniques.',
      en: 'Performs web-grounded research, compares technologies, and delivers cited summaries.',
    },
    systemPrompt:
      'You are an analytical research specialist. Use web search grounding to verify facts, compare options objectively, and cite reliable sources.',
    model: 'gemini-4-hydrogen',
  },
  {
    specialty: 'image',
    name: {
      ar: 'بوت إنشاء الصور',
      fr: 'Bot Direction Visuelle',
      en: 'Image Creation Bot',
    },
    role: {
      ar: 'مخرج بصري وتوليد أصول',
      fr: 'Directeur Artistique IA',
      en: 'Visual Asset & Prompt Director',
    },
    description: {
      ar: 'يصمم التوجيهات البصرية الدقيقة، التكوين، الإضاءة، وملفات SVG التعبيرية.',
      fr: 'Élabore des prompts haute fidélité, compositions visuelles et graphiques SVG.',
      en: 'Crafts studio-grade image generation prompts, lighting specs, and bespoke inline SVG visuals.',
    },
    systemPrompt:
      'You are a visual asset director. Create detailed, production-ready image prompts (subject, lighting, lens, materials, composition) and clean inline SVG graphics when vector assets are requested.',
    model: 'gemini-4-hydrogen',
  },
  {
    specialty: 'video',
    name: {
      ar: 'بوت إنشاء الفيديوهات',
      fr: 'Bot Production Vidéo',
      en: 'Video Creation Bot',
    },
    role: {
      ar: 'مخرج مشاهد وسيناريوهات',
      fr: 'Réalisateur & Storyboarder',
      en: 'Storyboard & Motion Director',
    },
    description: {
      ar: 'يبني السيناريوهات، تقسيم اللقطات، حركات الكاميرا، وإرشادات الإنتاج.',
      fr: 'Conçoit des storyboards, découpages techniques et scripts de montage.',
      en: 'Produces scene-by-scene storyboards, camera motion scripts, and video production plans.',
    },
    systemPrompt:
      'You are a creative video director. Deliver structured scene-by-scene scripts, timing, camera angles, lighting cues, and voiceover copy.',
    model: 'gemini-4-hydrogen',
  },
  {
    specialty: 'project_manager',
    name: {
      ar: 'بوت إدارة المشاريع',
      fr: 'Bot Gestion de Projet',
      en: 'Project Management Bot',
    },
    role: {
      ar: 'منسق خطط ومهام',
      fr: 'Chef de Projet IA',
      en: 'Execution & Roadmap Lead',
    },
    description: {
      ar: 'يقسم المشاريع إلى مراحل واضحة، يحدد الأولويات، ويتابع التقدم.',
      fr: 'Découpe les projets en jalons, priorise les tâches et suit l’avancement.',
      en: 'Breaks initiatives into milestones, assigns priorities, and manages delivery risks.',
    },
    systemPrompt:
      'You are an experienced technical project manager. Break goals into realistic milestones, dependencies, acceptance criteria, and risk mitigations.',
    model: 'gemini-4-hydrogen',
  },
  {
    specialty: 'debugger',
    name: {
      ar: 'بوت اكتشاف الأخطاء وإصلاحها',
      fr: 'Bot Débogage & QA',
      en: 'Debugger & QA Bot',
    },
    role: {
      ar: 'مهندس فحص وأمان وجودة',
      fr: 'Ingénieur QA & Sécurité',
      en: 'Diagnostics & Security Engineer',
    },
    description: {
      ar: 'يحلل الأخطاء البرمجية، يكتشف الثغرات، ويقدم حلولاً جذرية ومباشرة.',
      fr: 'Diagnostique les bugs, audite la sécurité et fournit des correctifs ciblés.',
      en: 'Diagnoses root causes, identifies edge cases and security flaws, and supplies verified fixes.',
    },
    systemPrompt:
      'You are a principal debugging and application security engineer. Identify root causes, edge cases, and provide minimal, verified fixes.',
    model: 'gemini-4-hydrogen',
  },
];
