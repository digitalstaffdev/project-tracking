import { isValidDateOnly } from "./dates";
import { isActiveStage, isStage, type Stage } from "./stages";
import type { Dataset, Deal, Owner } from "./types";
import { taskDue, toE164 } from "./reminders";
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
  let assigneeId = deal.assigneeId;
  let responsibleName = deal.responsibleName;
  if (parsed.value.nextAction && parsed.value.nextActionOwner === "us") {
    const users = data.users ?? [];
    const chosen = users.find((user) => user.id === (input.assigneeId ?? "").trim());
    if (users.length > 0 && !chosen) {
      return { ok: false, errors: { assigneeId: "Choose who on the team has this task." } };
    }
    if (chosen) {
      assigneeId = chosen.id;
      responsibleName = chosen.name;
    }
  }
  const updated: Deal = {
    ...deal,
    nextAction: parsed.value.nextAction,
    nextActionOwner: parsed.value.nextActionOwner,
    dueDate: parsed.value.dueDate,
    assigneeId,
    responsibleName,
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

export type TaskInput = {
  title: string;
  parentId?: string | null;
  owner: "" | Owner | null;
  assigneeId?: string | null;
  dueDate?: string | null;
};

export type TaskPatch = {
  title?: string;
  done?: boolean;
  blocker?: boolean;
  owner?: "" | Owner | null;
  assigneeId?: string | null;
  dueDate?: string | null;
  current?: boolean;
};

type TaskShape = {
  title: string;
  owner: Owner | null;
  assigneeId: string | null;
  dueDate: string | null;
};

function taskProblems(task: TaskShape, users: Dataset["users"], strict: boolean): FieldErrors {
  const errors: FieldErrors = {};
  if (!task.title.trim()) errors.title = "Enter a task.";
  if (task.owner !== "us" && task.owner !== "them") {
    if (strict) errors.owner = "Choose who this task is for.";
  } else if (task.owner === "us") {
    if (!task.assigneeId) errors.assigneeId = "Choose who on the team has this task.";
    else if (users.length > 0 && !users.some((user) => user.id === task.assigneeId)) errors.assigneeId = "Choose who on the team has this task.";
  }
  if (!task.dueDate) {
    if (strict) errors.dueDate = "Enter a due date.";
  } else if (!isValidDateOnly(task.dueDate)) {
    errors.dueDate = "Enter a real date.";
  }
  return errors;
}

function clearCurrentStep(deal: Deal, now: string): Deal {
  return { ...deal, nextAction: null, nextActionOwner: null, dueDate: null, taskDueDate: null, updatedAt: now };
}

function followTask(deal: Deal, task: TaskShape & { owner: Owner }, users: Dataset["users"], now: string): Deal {
  const assignee = task.owner === "us" ? users.find((user) => user.id === task.assigneeId) : undefined;
  return {
    ...deal,
    nextAction: task.title.trim(),
    nextActionOwner: task.owner,
    dueDate: task.owner === "us" ? task.dueDate : null,
    taskDueDate: task.dueDate,
    assigneeId: assignee ? assignee.id : deal.assigneeId,
    responsibleName: assignee ? assignee.name : deal.responsibleName,
    updatedAt: now,
  };
}

export function addProjectTask(data: Dataset, dealId: string, input: TaskInput, ids: IdSource): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This project is no longer in the tracker." } };
  const owner = input.owner === "us" || input.owner === "them" ? input.owner : null;
  const assigneeId = owner === "us" ? input.assigneeId?.trim() || null : null;
  const dueDate = input.dueDate?.trim() || null;
  const shape = { title: input.title.trim(), owner, assigneeId, dueDate };
  const errors = taskProblems(shape, data.users ?? [], true);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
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
    title: shape.title,
    done: false,
    blocker: false,
    owner,
    assigneeId,
    dueDate,
    current: false,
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
  const owner = patch.owner === undefined ? task.owner : patch.owner === "us" || patch.owner === "them" ? patch.owner : null;
  const dueDate = patch.dueDate === undefined ? task.dueDate : patch.dueDate?.trim() || null;
  const assigneeId = owner === "us" ? (patch.assigneeId === undefined ? task.assigneeId : patch.assigneeId?.trim() || null) : null;
  const done = patch.done ?? task.done;
  const wantsCurrent = patch.current === true && !done;
  const strict = wantsCurrent || patch.owner !== undefined || patch.dueDate !== undefined || patch.assigneeId !== undefined;
  const errors = taskProblems({ title, owner, assigneeId, dueDate }, data.users ?? [], strict && (wantsCurrent || !task.owner || patch.owner !== undefined || patch.dueDate !== undefined));
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const blocker = patch.blocker ?? task.blocker;
  const current = wantsCurrent || (patch.current === undefined && task.current && !done);
  const now = ids.now();
  const tasks = currentTasks.map((item) => {
    if (item.id === taskId) return { ...item, title, owner, assigneeId, dueDate, done, blocker, current };
    const cleared = wantsCurrent && item.dealId === task.dealId ? { ...item, current: false } : item;
    if (blocker && cleared.dealId === task.dealId) return { ...cleared, blocker: false };
    return cleared;
  });
  const saved = tasks.find((item) => item.id === taskId)!;
  let nextDeal = { ...deal, updatedAt: now };
  if (saved.current && saved.owner) nextDeal = followTask(nextDeal, { title: saved.title, owner: saved.owner, assigneeId: saved.assigneeId, dueDate: saved.dueDate }, data.users ?? [], now);
  else if (task.current && !saved.current) nextDeal = clearCurrentStep(deal, now);
  return { ok: true, data: { ...replaceDeal(data, nextDeal), tasks } };
}

/** Move whatever is in Next move into the archive and clear the drop zone. */
export function completeNextMove(data: Dataset, dealId: string, ids: IdSource): MutationResult {
  const deal = findDeal(data, dealId);
  if (!deal) return { ok: false, errors: { form: "This project is no longer in the tracker." } };
  const tasks = data.tasks ?? [];
  const current = tasks.find((task) => task.dealId === dealId && task.current && !task.done);
  if (current) return updateProjectTask(data, current.id, { done: true }, ids);
  const title = deal.nextAction?.trim() ?? "";
  if (!title) return { ok: false, errors: { form: "There is no next step to complete." } };
  const owner = deal.nextActionOwner === "us" || deal.nextActionOwner === "them" ? deal.nextActionOwner : null;
  const position = tasks.filter((task) => task.dealId === dealId && !task.parentId).reduce((max, task) => Math.max(max, task.position), 0) + 1;
  const task = {
    id: ids.id(),
    dealId,
    parentId: null,
    title,
    done: true,
    blocker: false,
    owner,
    assigneeId: owner === "us" ? deal.assigneeId : null,
    dueDate: taskDue(deal),
    current: false,
    position,
  };
  return {
    ok: true,
    data: {
      ...replaceDeal(data, clearCurrentStep(deal, ids.now())),
      tasks: [...tasks, task],
    },
  };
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
  const removedCurrent = currentTasks.some((item) => drop.has(item.id) && item.current);
  const now = ids.now();
  return {
    ok: true,
    data: {
      ...replaceDeal(data, removedCurrent ? clearCurrentStep(deal, now) : { ...deal, updatedAt: now }),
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
