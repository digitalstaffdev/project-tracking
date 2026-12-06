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

export type Dataset = {
  version: 1;
  deals: Deal[];
  contacts: Contact[];
  notes: Note[];
  teamMembers: TeamMember[];
  users: AccountUser[];
};
