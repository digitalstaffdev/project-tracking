import { useState } from "react";
import type { FormEvent } from "react";
import { formatDateOnly } from "../dates";
import { addProjectTask, liveIds, removeProjectTask, updateProjectTask } from "../mutations";
import { tasksForDeal } from "../queries";
import { useStore } from "../store";
import type { AccountUser, Owner, ProjectTask } from "../types";
import type { FieldErrors } from "../validation";
import { Dialog, FieldError, FormAlert } from "./Dialog";

export const TASK_DRAG_TYPE = "application/x-deal-task";

export function TaskList({ dealId }: { dealId: string }) {
  const { data, commit } = useStore();
  const tasks = tasksForDeal(data, dealId);
  const open = tasks.filter((task) => !task.done && !task.current);
  const archived = tasks.filter((task) => task.done);
  const rows = tableRows(open);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ProjectTask | null>(null);
  const [completing, setCompleting] = useState<ProjectTask | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const message = saveError ?? errors.title ?? errors.owner ?? errors.assigneeId ?? errors.dueDate ?? errors.form ?? null;

  return (
    <section className="panel" aria-labelledby="tasks-heading">
      <div className="section-head">
        <h2 id="tasks-heading">Tasks</h2>
        <button className="ghost icon-button" type="button" aria-label="Add task" aria-expanded={adding} onClick={() => setAdding((open) => !open)}>
          <PlusIcon />
        </button>
      </div>
      <p className="quiet">Drag a task into Next move.</p>
      <FormAlert message={message} />
      <div className="task-table-wrap">
        <table className="task-table">
          <thead>
            <tr>
              <th className="col-drag">
                <span className="sr-only">Drag</span>
              </th>
              <th>Task</th>
              <th>For</th>
              <th>Assignee</th>
              <th>Due</th>
              <th className="col-actions">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {adding ? (
              <NewTaskRow
                users={data.users}
                onCancel={() => setAdding(false)}
                onSave={async (input) => {
                  const result = await commit((dataset) => addProjectTask(dataset, dealId, input, liveIds()), {
                    method: "POST",
                    path: `/api/deals/${dealId}/tasks`,
                    body: input,
                  });
                  if (!result.ok) {
                    setErrors(result.errors ?? {});
                    setSaveError(result.message ?? null);
                    return false;
                  }
                  setErrors({});
                  setSaveError(null);
                  setAdding(false);
                  return true;
                }}
              />
            ) : null}
            {rows.length === 0 && !adding ? (
              <tr>
                <td className="quiet" colSpan={6}>
                  No tasks yet.
                </td>
              </tr>
            ) : null}
            {rows.map(({ task, depth }) => (
              <TaskRow key={task.id} task={task} depth={depth} users={data.users} onEdit={() => setEditing(task)} onComplete={() => setCompleting(task)} />
            ))}
          </tbody>
        </table>
      </div>
      <h3 id="archived-heading" className="archive-heading">
        Archived
      </h3>
      <div className="task-table-wrap">
        <table className="task-table archive-table">
          <thead>
            <tr>
              <th>Task</th>
              <th>For</th>
              <th>Assignee</th>
              <th>Due</th>
            </tr>
          </thead>
          <tbody>
            {archived.length === 0 ? (
              <tr>
                <td className="quiet" colSpan={4}>
                  No archived steps yet.
                </td>
              </tr>
            ) : (
              archived.map((task) => <ArchivedRow key={task.id} task={task} users={data.users} />)
            )}
          </tbody>
        </table>
      </div>
      {editing ? <EditTaskDialog task={editing} users={data.users} onClose={() => setEditing(null)} /> : null}
      {completing ? (
        <Dialog title="Complete this task?" onClose={() => setCompleting(null)}>
          <p>
            <strong>{completing.title}</strong> will move to Archived.
          </p>
          <div className="actions">
            <button type="button" onClick={() => setCompleting(null)}>
              Cancel
            </button>
            <button
              className="primary"
              type="button"
              onClick={() => {
                const task = completing;
                void (async () => {
                  const result = await commit((dataset) => updateProjectTask(dataset, task.id, { done: true }, liveIds()), {
                    method: "PATCH",
                    path: `/api/tasks/${task.id}`,
                    body: { done: true },
                  });
                  if (result.ok) setCompleting(null);
                })();
              }}
            >
              Complete task
            </button>
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}

function NewTaskRow({
  users,
  onCancel,
  onSave,
}: {
  users: AccountUser[];
  onCancel: () => void;
  onSave: (input: { title: string; owner: Owner | ""; assigneeId: string | null; dueDate: string }) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState<"" | Owner>("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSave({ title, owner, assigneeId: owner === "us" ? assigneeId || null : null, dueDate });
  }

  return (
    <tr>
      <td />
      <td>
        <input aria-label="Task" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Task" autoFocus />
      </td>
      <td>
        <select
          aria-label="Who this task is for"
          value={owner}
          onChange={(event) => {
            const next = event.target.value === "us" || event.target.value === "them" ? event.target.value : "";
            setOwner(next);
            if (next !== "us") setAssigneeId("");
          }}
        >
          <option value="">For</option>
          <option value="us">Us</option>
          <option value="them">Them</option>
        </select>
      </td>
      <td>
        <select aria-label="Assignee" value={assigneeId} disabled={owner !== "us"} onChange={(event) => setAssigneeId(event.target.value)}>
          <option value="">{owner === "us" ? "Choose a person" : "—"}</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input aria-label="Due date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
      </td>
      <td>
        <form className="task-save" onSubmit={submit}>
          <button type="submit">Add</button>
          <button type="button" className="ghost" onClick={onCancel}>
            Cancel
          </button>
        </form>
      </td>
    </tr>
  );
}

function TaskRow({
  task,
  depth,
  users,
  onEdit,
  onComplete,
}: {
  task: ProjectTask;
  depth: number;
  users: AccountUser[];
  onEdit: () => void;
  onComplete: () => void;
}) {
  const assignee = users.find((user) => user.id === task.assigneeId);
  return (
    <tr>
      <td>
        <span
          className="drag-handle"
          draggable
          role="button"
          tabIndex={0}
          aria-label={`Drag ${task.title} to Next move`}
          onDragStart={(event) => {
            event.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
            event.dataTransfer.setData("text/plain", task.id);
            event.dataTransfer.effectAllowed = "move";
          }}
        >
          <GripIcon />
        </span>
      </td>
      <td className="task-title" style={depth > 0 ? { paddingLeft: 16 } : undefined}>
        {task.title}
      </td>
      <td>{task.owner === "us" ? "Us" : task.owner === "them" ? "Them" : "—"}</td>
      <td>{task.owner === "us" ? (assignee?.name ?? "—") : "—"}</td>
      <td>{task.dueDate ? formatDateOnly(task.dueDate) : "—"}</td>
      <td>
        <div className="move-actions">
          <button className="ghost icon-button" type="button" aria-label={`Edit ${task.title}`} onClick={onEdit}>
            <PenIcon />
          </button>
          <button className="ghost icon-button" type="button" aria-label={`Complete ${task.title}`} onClick={onComplete}>
            <CheckIcon />
          </button>
        </div>
      </td>
    </tr>
  );
}

function EditTaskDialog({ task, users, onClose }: { task: ProjectTask; users: AccountUser[]; onClose: () => void }) {
  const { commit } = useStore();
  const [title, setTitle] = useState(task.title);
  const [owner, setOwner] = useState<"" | Owner>(task.owner ?? "");
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const titleId = `task-title-${task.id}`;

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

  async function remove() {
    const result = await commit((dataset) => removeProjectTask(dataset, task.id, liveIds()), {
      method: "DELETE",
      path: `/api/tasks/${task.id}`,
    });
    if (!result.ok) {
      setSaveError(result.message ?? result.errors?.form ?? "That task could not be deleted.");
      return;
    }
    onClose();
  }

  return (
    <Dialog title="Edit task" onClose={onClose}>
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
          <FieldError id={`${titleId}-owner`} message={errors.owner} />
        </div>
        {owner === "us" ? (
          <div className="field">
            <label htmlFor={`${titleId}-person`}>Assignee</label>
            <select id={`${titleId}-person`} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
              <option value="">Choose a person</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
            <FieldError id={`${titleId}-person-error`} message={errors.assigneeId} />
          </div>
        ) : null}
        <div className="field">
          <label htmlFor={`${titleId}-due`}>Due date</label>
          <input id={`${titleId}-due`} type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          <FieldError id={`${titleId}-due-error`} message={errors.dueDate} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">
            Save
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="danger" type="button" onClick={() => void remove()}>
            Delete
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ArchivedRow({ task, users }: { task: ProjectTask; users: AccountUser[] }) {
  const assignee = users.find((user) => user.id === task.assigneeId);
  return (
    <tr>
      <td className="task-title is-done">{task.title}</td>
      <td>{task.owner === "us" ? "Us" : task.owner === "them" ? "Them" : "—"}</td>
      <td>{task.owner === "us" ? (assignee?.name ?? "—") : "—"}</td>
      <td>{task.dueDate ? formatDateOnly(task.dueDate) : "—"}</td>
    </tr>
  );
}

function tableRows(tasks: ProjectTask[]): { task: ProjectTask; depth: number }[] {
  const ids = new Set(tasks.map((task) => task.id));
  const roots = tasks.filter((task) => !task.parentId || !ids.has(task.parentId));
  const rows: { task: ProjectTask; depth: number }[] = [];
  for (const root of roots) {
    rows.push({ task: root, depth: 0 });
    for (const child of tasks.filter((task) => task.parentId === root.id)) rows.push({ task: child, depth: 1 });
  }
  return rows;
}

function GripIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <circle cx="9" cy="6" r="1.4" />
      <circle cx="15" cy="6" r="1.4" />
      <circle cx="9" cy="12" r="1.4" />
      <circle cx="15" cy="12" r="1.4" />
      <circle cx="9" cy="18" r="1.4" />
      <circle cx="15" cy="18" r="1.4" />
    </svg>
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

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
