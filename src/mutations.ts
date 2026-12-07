import { isActiveStage, isStage, type Stage } from "./stages";
import type { Dataset, Deal, Owner } from "./types";
import { toE164 } from "./reminders";
import { blankToNull, parseOptionalDate, parseEmail, parseNextMove, type FieldErrors, type NextMoveInput } from "./validation";

export type IdSource = {
  id: () => string;
  now: () => string;
};

export function liveIds(): IdSource {
  return {
    id: () => crypto.randomUUID(),
    now: () => new Date().toISOString(),
  };
}

export type MutationResult =
  | { ok: true; data: Dataset; createdId?: string }
  | { ok: false; errors: FieldErrors };

export type DealDetailsInput = {
  title: string;
  company: string;
  stage: string;
  note: string;
  nextAction: string;
  nextActionOwner: "" | Owner;
  dueDate: string;
  description?: string;
  startDate?: string;
  projectDueDate?: string;
  nextTask?: string;
  assigneeId?: string;
  currentTask?: string;
  taskDueDate?: string;
};

function replaceDeal(data: Dataset, deal: Deal): Dataset {
  return { ...data, deals: data.deals.map((item) => (item.id === deal.id ? deal : item)) };
}

function findDeal(data: Dataset, dealId: string): Deal | undefined {
  return data.deals.find((deal) => deal.id === dealId);
}

export function createDeal(
  data: Dataset,
  input: { title: string; company: string },
  ids: IdSource,
): MutationResult {
  const title = input.title.trim();
  if (!title) return { ok: false, errors: { title: "Enter a deal title." } };
  const now = ids.now();
  const id = ids.id();
  const deal: Deal = {
    id,
    title,
    company: blankToNull(input.company),
    stage: "new",
    nextAction: null,
    nextActionOwner: null,
    dueDate: null,
    description: null,
    startDate: null,
    projectDueDate: null,
    nextTask: null,
    responsibleName: null,
    assigneeId: null,
    taskDueDate: null,
    lastReminderAt: null,
    createdAt: now,
    updatedAt: now,
  };
  return { ok: true, data: { ...data, deals: [deal, ...data.deals] }, createdId: id };
}

export function updateDealDetails(data: Dataset, dealId: string, input: DealDetailsInput, ids: IdSource): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This deal is no longer in the tracker." } };

  const errors: FieldErrors = {};
  const title = input.title.trim();
  if (!title) errors.title = "Enter a deal title.";
  if (!isStage(input.stage)) errors.stage = "Choose a stage.";
  if (errors.title || errors.stage || !isStage(input.stage)) return { ok: false, errors };

  const stage: Stage = input.stage;
  const assignee = resolveAssignee(data, deal, input);
  if (!assignee.ok) return assignee;
  const move = nextMoveAfterStageChange(deal, stage, input);
  if (!move.ok) return move;
  const project = projectFields(deal, stage, input, move.value, assignee.value);
  if (!project.ok) return project;

  const now = ids.now();
  const noteBody = input.note.trim();
  const notes =
    stage !== deal.stage && noteBody
      ? [{ id: ids.id(), dealId: deal.id, body: noteBody, createdAt: now }, ...data.notes]
      : data.notes;

  const updated: Deal = {
    ...deal,
    title,
    company: blankToNull(input.company),
    stage,
    nextAction: project.value.nextAction,
    nextActionOwner: project.value.nextActionOwner,
    dueDate: project.value.dueDate,
    description: project.value.description,
    startDate: project.value.startDate,
    projectDueDate: project.value.projectDueDate,
    nextTask: project.value.nextTask,
    responsibleName: project.value.responsibleName,
    assigneeId: project.value.assigneeId,
    taskDueDate: project.value.taskDueDate,
    updatedAt: now,
  };
  return { ok: true, data: { ...replaceDeal(data, updated), notes } };
}

function keptText(value: string | undefined, current: string | null): string | null {
  return value === undefined ? current : blankToNull(value);
}

function resolveAssignee(
  data: Dataset,
  deal: Deal,
  input: DealDetailsInput,
): { ok: true; value: { assigneeId: string | null; responsibleName: string | null } } | { ok: false; errors: FieldErrors } {
  if (input.assigneeId === undefined) {
    return { ok: true, value: { assigneeId: deal.assigneeId ?? null, responsibleName: deal.responsibleName ?? null } };
  }
  const raw = input.assigneeId.trim();
  if (!raw) return { ok: true, value: { assigneeId: null, responsibleName: null } };
  const user = (data.users ?? []).find((item) => item.id === raw);
  if (!user) return { ok: false, errors: { assigneeId: "Choose someone who can sign in." } };
  return { ok: true, value: { assigneeId: user.id, responsibleName: user.name } };
}

function projectFields(
  deal: Deal,
  stage: Stage,
  input: DealDetailsInput,
  move: { nextAction: string | null; nextActionOwner: Owner | null; dueDate: string | null },
  assignee: { assigneeId: string | null; responsibleName: string | null },
): { ok: true; value: Pick<Deal, "nextAction" | "nextActionOwner" | "dueDate" | "description" | "startDate" | "projectDueDate" | "nextTask" | "responsibleName" | "assigneeId" | "taskDueDate"> } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const start = input.startDate === undefined ? { ok: true as const, value: deal.startDate ?? null } : parseOptionalDate(input.startDate);
  const projectDue = input.projectDueDate === undefined ? { ok: true as const, value: deal.projectDueDate ?? null } : parseOptionalDate(input.projectDueDate);
  const taskDue = input.taskDueDate === undefined ? { ok: true as const, value: deal.taskDueDate ?? null } : parseOptionalDate(input.taskDueDate);
  if (!start.ok) errors.startDate = "Enter a valid start date.";
  if (!projectDue.ok) errors.projectDueDate = "Enter a valid project due date.";
  if (!taskDue.ok) errors.taskDueDate = "Enter a valid task due date.";
  if (!start.ok || !projectDue.ok || !taskDue.ok) return { ok: false, errors };

  const active = isActiveStage(stage);
  let nextAction = move.nextAction;
  let nextActionOwner = move.nextActionOwner;
  let dueDate = move.dueDate;
  let taskDueDate = active ? taskDue.value : null;
  const nextTask = active ? keptText(input.nextTask, deal.nextTask ?? null) : null;

  if (active && isActiveStage(deal.stage) && input.currentTask !== undefined) {
    const current = input.currentTask.trim();
    if (!current) {
      nextAction = null;
      nextActionOwner = null;
      dueDate = null;
      taskDueDate = null;
    } else {
      nextAction = current;
      nextActionOwner = "us";
      dueDate = taskDue.value;
      taskDueDate = taskDue.value;
    }
  } else if (active && !isActiveStage(deal.stage)) {
    taskDueDate = dueDate;
  }

  return {
    ok: true,
    value: {
      nextAction,
      nextActionOwner,
      dueDate,
      description: keptText(input.description, deal.description ?? null),
      startDate: start.value,
      projectDueDate: projectDue.value,
      nextTask,
      responsibleName: assignee.responsibleName,
      assigneeId: assignee.assigneeId,
      taskDueDate,
    },
  };
}

function nextMoveAfterStageChange(
  deal: Deal,
  stage: Stage,
  input: NextMoveInput,
): { ok: true; value: { nextAction: string | null; nextActionOwner: Owner | null; dueDate: string | null } } | { ok: false; errors: FieldErrors } {
  if (!isActiveStage(stage)) {
    return { ok: true, value: { nextAction: null, nextActionOwner: null, dueDate: null } };
  }
  if (!isActiveStage(deal.stage)) return parseNextMove(input);
  return {
    ok: true,
    value: {
      nextAction: deal.nextAction,
      nextActionOwner: deal.nextActionOwner,
      dueDate: deal.dueDate,
    },
  };
}

export function updateNextMove(data: Dataset, dealId: string, input: NextMoveInput, ids: IdSource): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This deal is no longer in the tracker." } };
  if (!isActiveStage(deal.stage)) {
    return { ok: false, errors: { form: "Reopen the deal before setting a next step." } };
  }
  const parsed = parseNextMove(input);
  if (!parsed.ok) return parsed;
  const updated: Deal = {
    ...deal,
    nextAction: parsed.value.nextAction,
    nextActionOwner: parsed.value.nextActionOwner,
    dueDate: parsed.value.dueDate,
    taskDueDate: parsed.value.nextActionOwner === "us" ? parsed.value.dueDate : deal.taskDueDate ?? null,
    updatedAt: ids.now(),
  };
  return { ok: true, data: replaceDeal(data, updated) };
}

export type ContactInput = {
  name: string;
  role: string;
  email: string;
  phone: string;
};

type ParsedContact = {
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
};

function parseContact(input: ContactInput): { ok: true; value: ParsedContact } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = "Enter a name.";
  const email = parseEmail(input.email);
  if (!email.ok) errors.email = email.message;
  if (!name || !email.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      role: blankToNull(input.role),
      email: email.email,
      phone: blankToNull(input.phone),
    },
  };
}

export function addContact(data: Dataset, dealId: string, input: ContactInput, ids: IdSource): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This deal is no longer in the tracker." } };
  const parsed = parseContact(input);
  if (!parsed.ok) return parsed;
  const now = ids.now();
  const contact = {
    id: ids.id(),
    dealId,
    name: parsed.value.name,
    role: parsed.value.role,
    email: parsed.value.email,
    phone: parsed.value.phone,
  };
  return {
    ok: true,
    data: {
      ...replaceDeal(data, { ...deal, updatedAt: now }),
      contacts: [...data.contacts, contact],
    },
  };
}

export function updateContact(data: Dataset, contactId: string, input: ContactInput, ids: IdSource): MutationResult {
  const contact = data.contacts.find((item) => item.id === contactId);
  if (!contact) return { ok: false, errors: { form: "That contact is no longer on this deal." } };
  const deal = findDeal(data, contact.dealId);
  if (!deal) return { ok: false, errors: { form: "This deal is no longer in the tracker." } };
  const parsed = parseContact(input);
  if (!parsed.ok) return parsed;
  const now = ids.now();
  const contacts = data.contacts.map((item) =>
    item.id === contactId
      ? {
          ...item,
          name: parsed.value.name,
          role: parsed.value.role,
          email: parsed.value.email,
          phone: parsed.value.phone,
        }
      : item,
  );
  return { ok: true, data: { ...replaceDeal(data, { ...deal, updatedAt: now }), contacts } };
}

export function removeContact(data: Dataset, contactId: string, ids: IdSource): MutationResult {
  const contact = data.contacts.find((item) => item.id === contactId);
  if (!contact) return { ok: false, errors: { form: "That contact is no longer on this deal." } };
  const deal = findDeal(data, contact.dealId);
  if (!deal) return { ok: false, errors: { form: "This deal is no longer in the tracker." } };
  return {
    ok: true,
    data: {
      ...replaceDeal(data, { ...deal, updatedAt: ids.now() }),
      contacts: data.contacts.filter((item) => item.id !== contactId),
    },
  };
}

export function saveUserPhone(data: Dataset, userId: string, phone: string): MutationResult {
  const user = data.users.find((item) => item.id === userId);
  if (!user) return { ok: false, errors: { form: "That person does not have a login." } };
  const trimmed = phone.trim();
  const next = trimmed ? toE164(trimmed) : null;
  if (trimmed && !next) return { ok: false, errors: { phone: "Enter a mobile number with an area code." } };
  return {
    ok: true,
    data: { ...data, users: data.users.map((item) => (item.id === userId ? { ...item, phone: next } : item)) },
  };
}

export function saveTeamMember(
  data: Dataset,
  input: { name: string; phone: string },
  ids: IdSource,
): MutationResult {
  const name = input.name.trim();
  if (!name) return { ok: false, errors: { name: "Enter a name." } };
  const phone = blankToNull(input.phone);
  if (phone && !toE164(phone)) return { ok: false, errors: { phone: "Enter a mobile number with an area code." } };
  const now = ids.now();
  const existing = data.teamMembers.find((member) => member.name.toLowerCase() === name.toLowerCase());
  const member = {
    id: existing?.id ?? ids.id(),
    name: existing?.name ?? name,
    phone,
    updatedAt: now,
  };
  const teamMembers = existing
    ? data.teamMembers.map((item) => (item.id === existing.id ? member : item))
    : [...data.teamMembers, member];
  return { ok: true, data: { ...data, teamMembers } };
}

export function stampReminders(data: Dataset, dealIds: string[], sentAt: string): MutationResult {
  const ids = new Set(dealIds);
  return {
    ok: true,
    data: {
      ...data,
      deals: data.deals.map((deal) => (ids.has(deal.id) ? { ...deal, lastReminderAt: sentAt } : deal)),
    },
  };
}

export type TaskPatch = {
  title?: string;
  done?: boolean;
  blocker?: boolean;
};

export function addProjectTask(
  data: Dataset,
  dealId: string,
  input: { title: string; parentId?: string | null },
  ids: IdSource,
): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This project is no longer in the tracker." } };
  const title = input.title.trim();
  if (!title) return { ok: false, errors: { title: "Enter a task." } };
  const existing = data.tasks ?? [];
  const parentId = input.parentId ?? null;
  if (parentId) {
    const parent = existing.find((task) => task.id === parentId && task.dealId === dealId);
    if (!parent) return { ok: false, errors: { form: "That task is no longer on this project." } };
    if (parent.parentId) return { ok: false, errors: { form: "A subtask cannot have its own subtask." } };
  }
  const siblings = existing.filter((task) => task.dealId === dealId && task.parentId === parentId);
  const position = siblings.reduce((max, task) => Math.max(max, task.position), 0) + 1;
  const task = {
    id: ids.id(),
    dealId,
    parentId,
    title,
    done: false,
    blocker: false,
    position,
  };
  return {
    ok: true,
    data: {
      ...replaceDeal(data, { ...deal, updatedAt: ids.now() }),
      tasks: [...existing, task],
    },
    createdId: task.id,
  };
}

export function updateProjectTask(data: Dataset, taskId: string, patch: TaskPatch, ids: IdSource): MutationResult {
  const currentTasks = data.tasks ?? [];
  const task = currentTasks.find((item) => item.id === taskId);
  if (!task) return { ok: false, errors: { form: "That task is no longer on this project." } };
  const deal = findDeal(data, task.dealId);
  if (!deal) return { ok: false, errors: { form: "This project is no longer in the tracker." } };
  const title = patch.title === undefined ? task.title : patch.title.trim();
  if (!title) return { ok: false, errors: { title: "Enter a task." } };
  const blocker = patch.blocker ?? task.blocker;
  const tasks = currentTasks.map((item) => {
    if (item.id === taskId) {
      return { ...item, title, done: patch.done ?? item.done, blocker };
    }
    if (blocker && item.dealId === task.dealId) return { ...item, blocker: false };
    return item;
  });
  return { ok: true, data: { ...replaceDeal(data, { ...deal, updatedAt: ids.now() }), tasks } };
}

export function removeProjectTask(data: Dataset, taskId: string, ids: IdSource): MutationResult {
  const currentTasks = data.tasks ?? [];
  const task = currentTasks.find((item) => item.id === taskId);
  if (!task) return { ok: false, errors: { form: "That task is no longer on this project." } };
  const deal = findDeal(data, task.dealId);
  if (!deal) return { ok: false, errors: { form: "This project is no longer in the tracker." } };
  const drop = new Set<string>([taskId]);
  for (const item of currentTasks) {
    if (item.parentId && drop.has(item.parentId)) drop.add(item.id);
  }
  return {
    ok: true,
    data: {
      ...replaceDeal(data, { ...deal, updatedAt: ids.now() }),
      tasks: currentTasks.filter((item) => !drop.has(item.id)),
    },
  };
}

export function addNote(data: Dataset, dealId: string, body: string, ids: IdSource): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This deal is no longer in the tracker." } };
  const text = body.trim();
  if (!text) return { ok: false, errors: { body: "Enter a note." } };
  const now = ids.now();
  const note = { id: ids.id(), dealId, body: text, createdAt: now };
  return {
    ok: true,
    data: {
      ...replaceDeal(data, { ...deal, updatedAt: now }),
      notes: [note, ...data.notes],
    },
  };
}
