import type { Stage } from "./stages";

export type Owner = "us" | "them";

export type Deal = {
  id: string;
  title: string;
  company: string | null;
  stage: Stage;
  nextAction: string | null;
  nextActionOwner: Owner | null;
  dueDate: string | null;
  description: string | null;
  startDate: string | null;
  projectDueDate: string | null;
  nextTask: string | null;
  responsibleName: string | null;
  assigneeId: string | null;
  taskDueDate: string | null;
  lastReminderAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AccountUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
};

export type TeamMember = {
  id: string;
  name: string;
  phone: string | null;
  updatedAt: string;
};

export type Contact = {
  id: string;
  dealId: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
};

export type Note = {
  id: string;
  dealId: string;
  body: string;
  createdAt: string;
};

/** A task on a project. One open task can be current, and one can be the blocker. */
export type ProjectTask = {
  id: string;
  dealId: string;
  parentId: string | null;
  title: string;
  done: boolean;
  blocker: boolean;
  owner: Owner | null;
  assigneeId: string | null;
  dueDate: string | null;
  current: boolean;
  position: number;
};

export type Dataset = {
  version: 1;
  deals: Deal[];
  contacts: Contact[];
  notes: Note[];
  tasks: ProjectTask[];
  teamMembers: TeamMember[];
  users: AccountUser[];
};
