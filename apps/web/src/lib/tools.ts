export const classroomTools = [
  {
    id: "report-card",
    name: "Report Card Comment Generator",
    summary: "Turn a few notes about a student into a comment for a family.",
    href: "/tools/report-card",
  },
  {
    id: "eal-adjuster",
    name: "EAL Adjuster",
    summary: "Rewrite a text for a reading level, and keep the words you choose.",
    href: "/tools/eal-adjuster",
  },
  {
    id: "assessment-generator",
    name: "Assessment Generator",
    summary: "Write a multiple choice assessment for a grade and a text.",
    href: "/tools/assessment-generator",
  },
  {
    id: "content-generator",
    name: "Content Generator",
    summary: "Write a class text, such as an essay, story, article, or poem.",
    href: "/tools/content-generator",
  },
  {
    id: "ai-grading",
    name: "AI Powered Grading",
    summary: "Read a mark scheme, mark one student's work more than once, and download the marks you keep.",
    href: "/tools/ai-grading",
  },
  {
    id: "screen-monitor",
    name: "Screen Monitor",
    summary: "Watch a student's screen live while they work on their own device.",
    href: "/tools/screen-monitor",
  },
  {
    id: "exam-builder",
    name: "Exam Builder",
    summary: "Browse your subject question bank, add your own questions, write new ones from the bank with AI, and export the exam and the mark scheme.",
    href: "/tools/exam-builder",
  },
  {
    id: "lesson-planner",
    name: "Lesson Planner",
    summary: "Plan a lesson from the subject, the class, and the time you have.",
    href: "/tools/lesson-planner",
  },
  {
    id: "rubric-maker",
    name: "Rubric Maker",
    summary: "Turn a task into levels a student can read, from what starting looks like through to what secure looks like.",
    href: "/tools/rubric-maker",
  },
  {
    id: "work-feedback",
    name: "Work Feedback",
    summary: "Read one student's work against a rubric and write comments they can act on.",
    href: "/tools/work-feedback",
  },
  {
    id: "exit-ticket",
    name: "Exit Ticket",
    summary: "Write a few short checks for the end of a lesson, so you can see who is ready to move on.",
    href: "/tools/exit-ticket",
  },
  {
    id: "substitute-plan",
    name: "Substitute Plan",
    summary: "Write a lesson a cover teacher can run without you, including the timing, the materials, and what to do if the class finishes early.",
    href: "/tools/substitute-plan",
  },
  {
    id: "group-maker",
    name: "Group Maker",
    summary: "Split a class into groups from the names and the rules you give, such as who should work together and who should be kept apart.",
    href: "/tools/group-maker",
  },
  {
    id: "classroom-chatbot",
    name: "Classroom Chatbot",
    summary: "Set up a chatbot students can use in class. You choose the rules it follows, read the chats, and have it play a person or help with a task.",
    href: "/tools/classroom-chatbot",
  },
] as const;

export const myToolsId = "my-tools";

export const managedTools = [
  ...classroomTools,
  {
    id: myToolsId,
    name: "My Tools",
    summary: "Tools a teacher describes and keeps. Each one returns a written result.",
    href: "/tools/mine/new",
  },
] as const;

export const toolAreas = [
  {
    id: "classroom",
    label: "Area 1",
    title: "Classroom tools",
    summary: "A tool we made for one job. You fill in a few boxes and get a result.",
  },
  {
    id: "chat",
    label: "Area 2",
    title: "Chat",
    summary: "Start a chatbot, or open an older conversation and continue it.",
    href: "/chat",
  },
  {
    id: "later",
    label: "Area 3",
    title: "My Tools",
    summary: "Tools you described yourself. Each one asks for what changes, then writes a result.",
  },
] as const;
