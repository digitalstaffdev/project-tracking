import { isActiveStage, isStage, type Stage } from "./stages";
import type { Dataset, Deal, Owner } from "./types";
import { blankToNull, parseEmail, parseNextMove, type FieldErrors, type NextMoveInput } from "./validation";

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
  const move = nextMoveAfterStageChange(deal, stage, input);
  if (!move.ok) return move;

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
    nextAction: move.value.nextAction,
    nextActionOwner: move.value.nextActionOwner,
    dueDate: move.value.dueDate,
    updatedAt: now,
  };
  return { ok: true, data: { ...replaceDeal(data, updated), notes } };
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
