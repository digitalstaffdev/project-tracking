import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { OwnerBadge, StageBadge, UrgencyBadge } from "../components/Badges";
import { ContactDialog } from "../components/ContactDialog";
import { Dialog, FormAlert } from "../components/Dialog";
import { EditDealDialog } from "../components/EditDealDialog";
import { NextMoveDialog } from "../components/NextMoveDialog";
import { dashboardReturnPath } from "../dashboardState";
import { dueStatus, formatDateOnly, formatTimestamp } from "../dates";
import { reminderTarget, taskDue } from "../reminders";
import { addNote, liveIds, removeContact } from "../mutations";
import { contactsForDeal, hasNextAction, notesForDeal } from "../queries";
import { isActiveStage, STAGE_LABEL } from "../stages";
import { useStore } from "../store";
import type { Contact, Deal, TeamMember } from "../types";
import type { FieldErrors } from "../validation";

export function DealPage() {
  const { dealId } = useParams();
  const { data, today, commit } = useStore();
  const deal = data.deals.find((item) => item.id === dealId);
  const [editing, setEditing] = useState(false);
  const [nextMoveOpen, setNextMoveOpen] = useState(false);
  const [contactEditor, setContactEditor] = useState<Contact | null | "add" | "closed">("closed");
  const [removing, setRemoving] = useState<Contact | null>(null);

  useEffect(() => {
    document.title = deal ? `${deal.title} · Deal Tracker` : "Deal not found · Deal Tracker";
  }, [deal]);

  if (!deal || !dealId) {
    return (
      <div className="app">
        <AppHeader />
        <main className="shell">
          <h1>This deal is not in the tracker</h1>
          <p>It may have been opened from another browser, or the address is wrong.</p>
          <Link className="text-link" to={dashboardReturnPath()}>
            Back to dashboard
          </Link>
        </main>
      </div>
    );
  }

  const contacts = contactsForDeal(data, deal.id);
  const notes = notesForDeal(data, deal.id);
  const active = isActiveStage(deal.stage);
  const status = deal.nextActionOwner === "us" ? dueStatus(deal.dueDate, today) : "none";

  return (
    <div className="app">
      <AppHeader />
      <main className="shell detail">
        <Link className="text-link" to={dashboardReturnPath()}>
          Back to dashboard
        </Link>
        <section className="panel deal-header">
          <div className="deal-top">
            <h1>{deal.title}</h1>
            <StageBadge stage={deal.stage} />
          </div>
          <p className="company">{deal.company ?? "No client"}</p>
          {deal.description ? <p>{deal.description}</p> : null}
          <dl className="facts">
            <dt>Start</dt>
            <dd>{deal.startDate ? <time dateTime={deal.startDate}>{formatDateOnly(deal.startDate)}</time> : "Not set"}</dd>
            <dt>Project due</dt>
            <dd>{deal.projectDueDate ? <time dateTime={deal.projectDueDate}>{formatDateOnly(deal.projectDueDate)}</time> : "Not set"}</dd>
            <dt>Responsible</dt>
            <dd>{deal.responsibleName ?? "Not set"}</dd>
            <dt>Next task</dt>
            <dd>{deal.nextTask ?? "Not set"}</dd>
            <dt>Text reminder</dt>
            <dd>{reminderLine(deal, contacts, data.teamMembers)}</dd>
          </dl>
          <button type="button" onClick={() => setEditing(true)}>
            Edit details
          </button>
        </section>
        <section className="panel" aria-labelledby="next-move-heading">
          <h2 id="next-move-heading">Next move</h2>
          {active && hasNextAction(deal) && deal.nextAction ? (
            <>
              <dl className="facts">
                <dt>Current task</dt>
                <dd>{deal.nextAction}</dd>
                <dt>Ball in court</dt>
                <dd>{deal.nextActionOwner ? <OwnerBadge owner={deal.nextActionOwner} /> : "Not set"}</dd>
                <dt>Task due</dt>
                <dd>
                  {taskDue(deal) ? (
                    <>
                      {deal.nextActionOwner === "us" && (status === "overdue" || status === "today") ? <UrgencyBadge status={status} /> : null}{" "}
                      <time dateTime={taskDue(deal) ?? undefined}>{formatDateOnly(taskDue(deal) ?? "")}</time>
                    </>
                  ) : (
                    "No due date"
                  )}
                </dd>
              </dl>
              <button type="button" onClick={() => setNextMoveOpen(true)}>
                Edit next step
              </button>
            </>
          ) : null}
          {active && !hasNextAction(deal) ? (
            <div className="stack">
              <p className="needs">Needs next step</p>
              <button type="button" onClick={() => setNextMoveOpen(true)}>
                Add next step
              </button>
            </div>
          ) : null}
          {!active ? (
            <p>{`${STAGE_LABEL[deal.stage]}. Next steps stay off until the deal is reopened from Edit details.`}</p>
          ) : null}
        </section>
        <section className="panel" aria-labelledby="contacts-heading">
          <div className="section-head">
            <h2 id="contacts-heading">Contacts</h2>
            <button type="button" onClick={() => setContactEditor("add")}>
              Add contact
            </button>
          </div>
          {contacts.length === 0 ? <p className="quiet">No contacts yet.</p> : null}
          <ul className="contact-list">
            {contacts.map((contact) => (
              <li key={contact.id} className="contact-card">
                <div>
                  <strong>{contact.name}</strong>
                  {contact.role ? <p className="quiet">{contact.role}</p> : null}
                  {contact.email ? (
                    <p>
                      <a href={`mailto:${contact.email}`}>{contact.email}</a>
                    </p>
                  ) : null}
                  {contact.phone ? (
                    <p>
                      <a href={`tel:${contact.phone}`}>{contact.phone}</a>
                    </p>
                  ) : null}
                </div>
                <div className="actions">
                  <button type="button" onClick={() => setContactEditor(contact)}>
                    Edit {contact.name}
                  </button>
                  <button type="button" onClick={() => setRemoving(contact)}>
                    Remove {contact.name}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <NotesSection dealId={deal.id} notes={notes} commit={commit} />
      </main>
      {editing ? <EditDealDialog deal={deal} onClose={() => setEditing(false)} /> : null}
      {nextMoveOpen ? <NextMoveDialog deal={deal} onClose={() => setNextMoveOpen(false)} /> : null}
      {contactEditor !== "closed" ? (
        <ContactDialog
          dealId={deal.id}
          contact={contactEditor === "add" ? null : contactEditor}
          onClose={() => setContactEditor("closed")}
        />
      ) : null}
      {removing ? (
        <RemoveContactDialog contact={removing} commit={commit} onClose={() => setRemoving(null)} />
      ) : null}
    </div>
  );
}

function reminderLine(deal: Deal, contacts: Contact[], team: TeamMember[]): string {
  if (!isActiveStage(deal.stage)) return "No texts while this project is inactive.";
  const target = reminderTarget(deal, contacts, team);
  if (target.reason) return target.reason;
  const last = deal.lastReminderAt ? ` Last text ${formatTimestamp(deal.lastReminderAt)}.` : " No text sent yet.";
  return `Every other morning to ${target.name}.${last}`;
}

function NotesSection({
  dealId,
  notes,
  commit,
}: {
  dealId: string;
  notes: ReturnType<typeof notesForDeal>;
  commit: ReturnType<typeof useStore>["commit"];
}) {
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = await commit((current) => addNote(current, dealId, body, liveIds()), {
      method: "POST",
      path: `/api/deals/${dealId}/notes`,
      body: { body },
    });
    if (!result.ok) {
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return;
    }
    setBody("");
    setErrors({});
    setSaveError(null);
  }

  return (
    <section className="panel" aria-labelledby="notes-heading">
      <h2 id="notes-heading">Notes</h2>
      <form className="form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <div className="field">
          <label htmlFor="note-body">Note</label>
          <textarea
            id="note-body"
            rows={4}
            value={body}
            aria-invalid={Boolean(errors.body)}
            aria-describedby={errors.body ? "note-body-error" : undefined}
            onChange={(event) => setBody(event.target.value)}
          />
          {errors.body ? (
            <p id="note-body-error" className="error">
              {errors.body}
            </p>
          ) : null}
        </div>
        <div className="actions">
          <button className="primary" type="submit">
            Add note
          </button>
        </div>
      </form>
      {notes.length === 0 ? <p className="quiet">No notes yet.</p> : null}
      <ul className="note-list">
        {notes.map((note) => (
          <li key={note.id}>
            <time dateTime={note.createdAt}>{formatTimestamp(note.createdAt)}</time>
            <p className="note-body">{note.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RemoveContactDialog({
  contact,
  commit,
  onClose,
}: {
  contact: Contact;
  commit: ReturnType<typeof useStore>["commit"];
  onClose: () => void;
}) {
  const [saveError, setSaveError] = useState<string | null>(null);

  async function remove() {
    const result = await commit((current) => removeContact(current, contact.id, liveIds()), {
      method: "DELETE",
      path: `/api/contacts/${contact.id}`,
    });
    if (!result.ok) {
      setSaveError(result.message ?? result.errors?.form ?? "Could not remove that contact.");
      return;
    }
    onClose();
  }

  return (
    <Dialog title="Remove contact" onClose={onClose}>
      <FormAlert message={saveError} />
      <p>Remove {contact.name} from this deal? Other deals are not affected.</p>
      <div className="actions">
        <button className="danger" type="button" onClick={remove}>
          Remove
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
