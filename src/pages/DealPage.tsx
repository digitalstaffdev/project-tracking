import { useEffect, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { AppHeader } from "../components/AppHeader";
import { OwnerBadge, StageBadge, UrgencyBadge } from "../components/Badges";
import { ContactDialog } from "../components/ContactDialog";
import { Dialog, FieldError, FormAlert } from "../components/Dialog";
import { EditDealDialog } from "../components/EditDealDialog";
import { NextMoveDialog } from "../components/NextMoveDialog";
import { TASK_DRAG_TYPE, TaskList } from "../components/TaskList";
import { dashboardReturnPath } from "../dashboardState";
import { dueStatus, formatDateOnly, formatTimestamp } from "../dates";
import { assigneeOf, reminderTarget, taskDue } from "../reminders";
import { addNote, completeNextMove, liveIds, removeContact, updateProjectTask } from "../mutations";
import { contactsForDeal, hasNextAction, notesForDeal, tasksForDeal } from "../queries";
import { isActiveStage, STAGE_LABEL } from "../stages";
import { useStore } from "../store";
import type { AccountUser, Contact, Deal, Owner, ProjectTask } from "../types";
import type { FieldErrors } from "../validation";

export function DealPage() {
  const { dealId } = useParams();
  const { data, today, commit } = useStore();
  const deal = data.deals.find((item) => item.id === dealId);
  const [editing, setEditing] = useState(false);
  const [nextMoveOpen, setNextMoveOpen] = useState(false);
  const [contactEditor, setContactEditor] = useState<Contact | null | "add" | "closed">("closed");
  const [removing, setRemoving] = useState<Contact | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [editingTask, setEditingTask] = useState(false);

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

  const projectId = deal.id;
  const contacts = contactsForDeal(data, deal.id);
  const notes = notesForDeal(data, deal.id);
  const currentTask = tasksForDeal(data, deal.id).find((task) => task.current && !task.done) ?? null;
  const active = isActiveStage(deal.stage);
  const stepTitle = currentTask?.title ?? (hasNextAction(deal) ? deal.nextAction : null);
  const stepOwner = currentTask ? currentTask.owner : deal.nextActionOwner;
  const stepDue = currentTask ? currentTask.dueDate : taskDue(deal);
  const stepStatus = stepOwner === "us" ? dueStatus(stepDue, today) : "none";
  const stepAssigneeId = currentTask ? (currentTask.owner === "us" ? currentTask.assigneeId : null) : stepOwner === "us" ? deal.assigneeId : null;
  const stepAssignee = stepAssigneeId ? data.users.find((user) => user.id === stepAssigneeId) : undefined;

  async function dropTask(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDropOver(false);
    const taskId = event.dataTransfer.getData(TASK_DRAG_TYPE) || event.dataTransfer.getData("text/plain");
    if (!taskId) return;
    const result = await commit((dataset) => updateProjectTask(dataset, taskId, { current: true }, liveIds()), {
      method: "PATCH",
      path: `/api/tasks/${taskId}`,
      body: { current: true },
    });
    setMoveError(result.ok ? null : (result.message ?? result.errors?.form ?? "That task could not be moved."));
  }

  async function completeShownStep(): Promise<boolean> {
    const result = await commit((dataset) => completeNextMove(dataset, projectId, liveIds()), {
      method: "POST",
      path: `/api/deals/${projectId}/next-move/complete`,
    });
    setMoveError(result.ok ? null : (result.message ?? result.errors?.form ?? "That step could not be completed."));
    return result.ok;
  }

  return (
    <div className="app">
      <AppHeader />
      <main className="shell detail">
        <Link className="text-link back-link" to={dashboardReturnPath()}>
          Back to dashboard
        </Link>
        <section className="panel deal-header">
          <div className="deal-top">
            <div>
              <div className="title-row">
                <h1>{deal.title}</h1>
                <StageBadge stage={deal.stage} />
              </div>
              <p className="client-name">{deal.company ?? "No client"}</p>
              {deal.description ? <p className="description">{deal.description}</p> : null}
            </div>
            <button className="ghost" type="button" onClick={() => setEditing(true)}>
              Edit details
            </button>
          </div>
          <dl className="facts-row">
            <div>
              <dt>Start</dt>
              <dd>{deal.startDate ? <time dateTime={deal.startDate}>{formatDateOnly(deal.startDate)}</time> : "Not set"}</dd>
            </div>
            <div>
              <dt>Project due</dt>
              <dd className={deal.projectDueDate && dueStatus(deal.projectDueDate, today) === "overdue" ? "date-late" : undefined}>
                {deal.projectDueDate ? <time dateTime={deal.projectDueDate}>{formatDateOnly(deal.projectDueDate)}</time> : "Not set"}
              </dd>
            </div>
            <div>
              <dt>Assignee</dt>
              <dd>{assigneeOf(deal, data.users)?.name ?? "Unassigned"}</dd>
            </div>
            <div>
              <dt>Next task</dt>
              <dd>{deal.nextTask ?? "Not set"}</dd>
            </div>
            <div>
              <dt>Text reminder</dt>
              <dd>{reminderLine(deal, data.users)}</dd>
            </div>
          </dl>
        </section>
        <section
          className={dropOver ? "panel next-move is-drop-over" : "panel next-move"}
          aria-labelledby="next-move-heading"
          onDragOver={
            active && !stepTitle
              ? (event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setDropOver(true);
                }
              : undefined
          }
          onDragLeave={(event) => {
            const next = event.relatedTarget;
            if (next instanceof Node && event.currentTarget.contains(next)) return;
            setDropOver(false);
          }}
          onDrop={active && !stepTitle ? (event) => void dropTask(event) : undefined}
        >
          <div className="section-head">
            <h2 id="next-move-heading">Next move</h2>
            {active && !currentTask && !hasNextAction(deal) ? (
              <button className="ghost" type="button" onClick={() => setNextMoveOpen(true)}>
                Add next step
              </button>
            ) : null}
          </div>
          <FormAlert message={confirming ? null : moveError} />
          {stepTitle ? (
            <dl className="facts-row facts-move">
              <div>
                <dt>Current task</dt>
                <dd>{stepTitle}</dd>
              </div>
              <div>
                <dt>Ball in court</dt>
                <dd>{stepOwner ? <OwnerBadge owner={stepOwner} /> : "Not set"}</dd>
              </div>
              <div>
                <dt>Assignee</dt>
                <dd>{stepOwner === "us" ? (stepAssignee?.name ?? "Unassigned") : "—"}</dd>
              </div>
              <div>
                <dt>Task due</dt>
                <dd>
                  {stepDue ? (
                    <>
                      {stepOwner === "us" && (stepStatus === "overdue" || stepStatus === "today") ? <UrgencyBadge status={stepStatus} /> : null}{" "}
                      <time dateTime={stepDue}>{formatDateOnly(stepDue)}</time>
                    </>
                  ) : (
                    "No due date"
                  )}
                </dd>
              </div>
              {active ? (
                <div className="move-actions">
                  <button className="ghost icon-button" type="button" aria-label="Edit current task" onClick={() => (currentTask ? setEditingTask(true) : setNextMoveOpen(true))}>
                    <PenIcon />
                  </button>
                  <button className="ghost icon-button" type="button" aria-label="Complete task" onClick={() => setConfirming(true)}>
                    <CheckIcon />
                  </button>
                </div>
              ) : null}
            </dl>
          ) : null}
          {active && !stepTitle ? (
            <div className={dropOver ? "drop-zone is-over" : "drop-zone"}>Drop a task here</div>
          ) : null}
          {!active ? (
            <p>{`${STAGE_LABEL[deal.stage]}. Next steps stay off until the deal is reopened from Edit details.`}</p>
          ) : null}
        </section>
        <TaskList dealId={deal.id} />
        <div className="detail-split">
        <NotesSection dealId={deal.id} notes={notes} commit={commit} />
        <section className="panel" aria-labelledby="contacts-heading">
          <div className="section-head">
            <h2 id="contacts-heading">Contacts</h2>
            <button className="ghost" type="button" onClick={() => setContactEditor("add")}>
              + Add contact
            </button>
          </div>
          {contacts.length === 0 ? <p className="quiet">No contacts yet.</p> : null}
          <ul className="contact-list">
            {contacts.map((contact) => (
              <li key={contact.id} className="contact-card">
                <div>
                  <strong>{contact.name}</strong>
                  {contact.role ? <p className="quiet">{contact.role}</p> : null}
                  {contact.phone ? (
                    <p className="contact-line">
                      <PhoneIcon />
                      <a href={`tel:${contact.phone}`}>{contact.phone}</a>
                    </p>
                  ) : null}
                  {contact.email ? (
                    <p className="contact-line">
                      <MailIcon />
                      <a href={`mailto:${contact.email}`}>{contact.email}</a>
                    </p>
                  ) : null}
                </div>
                <div className="contact-actions">
                  <button className="text-action" type="button" onClick={() => setContactEditor(contact)}>
                    Edit
                  </button>
                  <button className="text-action text-danger" type="button" onClick={() => setRemoving(contact)}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        </div>
      </main>
      {editing ? <EditDealDialog deal={deal} onClose={() => setEditing(false)} /> : null}
      {nextMoveOpen ? <NextMoveDialog deal={deal} onClose={() => setNextMoveOpen(false)} /> : null}
      {editingTask && currentTask ? (
        <EditCurrentTaskDialog task={currentTask} users={data.users} onClose={() => setEditingTask(false)} />
      ) : null}
      {confirming && stepTitle ? (
        <Dialog title="Complete this task?" onClose={() => setConfirming(false)}>
          <p>
            <strong>{stepTitle}</strong> will leave Next move and move to Archived.
          </p>
          <FormAlert message={moveError} />
          <div className="actions">
            <button type="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
            <button
              className="primary"
              type="button"
              onClick={() => {
                void completeShownStep().then((ok) => {
                  if (ok) setConfirming(false);
                });
              }}
            >
              Complete task
            </button>
          </div>
        </Dialog>
      ) : null}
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

function reminderLine(deal: Deal, users: AccountUser[]): string {
  if (!isActiveStage(deal.stage)) return "No texts while this project is inactive.";
  const target = reminderTarget(deal, users);
  if (target.reason) return target.reason;
  return `${target.name} is texted 5, 3, and 1 day before the due date, then every day once it is overdue.`;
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
          <label className="sr-only" htmlFor="note-body">Note</label>
          <textarea
            id="note-body"
            rows={2}
            placeholder="What changed?"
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
        <div className="actions note-actions">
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

function PhoneIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 4h3l2 5-2 1a12 12 0 0 0 5 5l1-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 7 9-7" />
    </svg>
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

function EditCurrentTaskDialog({ task, users, onClose }: { task: ProjectTask; users: AccountUser[]; onClose: () => void }) {
  const { commit } = useStore();
  const [title, setTitle] = useState(task.title);
  const [owner, setOwner] = useState<"" | Owner>(task.owner ?? "");
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const titleId = `edit-task-title-${task.id}`;
  const dueId = `edit-task-due-${task.id}`;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const body = { title, owner, assigneeId: owner === "us" ? assigneeId || null : null, dueDate };
    const result = await commit((dataset) => updateProjectTask(dataset, task.id, body, liveIds()), {
      method: "PATCH",
      path: `/api/tasks/${task.id}`,
      body,
    });
    if (!result.ok) {
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return;
    }
    onClose();
  }

  return (
    <Dialog title="Edit current task" onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <div className="field">
          <label htmlFor={titleId}>Task</label>
          <input id={titleId} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} />
          <FieldError id={`${titleId}-error`} message={errors.title} />
        </div>
        <div className="field">
          <label htmlFor={`${titleId}-for`}>Who it is for</label>
          <select
            id={`${titleId}-for`}
            value={owner}
            onChange={(event) => {
              const next = event.target.value === "us" || event.target.value === "them" ? event.target.value : "";
              setOwner(next);
              if (next !== "us") setAssigneeId("");
            }}
          >
            <option value="">Choose</option>
            <option value="us">Us</option>
            <option value="them">Them</option>
          </select>
          <FieldError id={`${titleId}-owner-error`} message={errors.owner} />
        </div>
        {owner === "us" ? (
          <div className="field">
            <label htmlFor={`${titleId}-assignee`}>Assignee</label>
            <select id={`${titleId}-assignee`} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
              <option value="">Choose a person</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
            <FieldError id={`${titleId}-assignee-error`} message={errors.assigneeId} />
          </div>
        ) : null}
        <div className="field">
          <label htmlFor={dueId}>Due date</label>
          <input id={dueId} type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          <FieldError id={`${dueId}-error`} message={errors.dueDate} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">
            Save
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function PenIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
