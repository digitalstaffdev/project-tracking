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
  createdAt: string;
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
};
