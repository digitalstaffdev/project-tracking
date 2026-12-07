import { useState } from "react";
import type { FormEvent } from "react";
import { addProjectTask, liveIds, removeProjectTask, updateProjectTask } from "../mutations";
import { tasksForDeal } from "../queries";
import { useStore } from "../store";
import type { ProjectTask } from "../types";
import type { FieldErrors } from "../validation";
import { FormAlert } from "./Dialog";

export function TaskList({ dealId }: { dealId: string }) {
  const { data, commit } = useStore();
  const tasks = tasksForDeal(data, dealId);
  const roots = tasks.filter((task) => !task.parentId);
  const [title, setTitle] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [addingUnder, setAddingUnder] = useState<string | null>(null);

  async function add(parentId: string | null, value: string): Promise<boolean> {
    const result = await commit((current) => addProjectTask(current, dealId, { title: value, parentId }, liveIds()), {
      method: "POST",
      path: `/api/deals/${dealId}/tasks`,
      body: { title: value, parentId },
    });
    if (!result.ok) {
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return false;
    }
    setErrors({});
    setSaveError(null);
    return true;
  }

  async function onAddRoot(event: FormEvent) {
    event.preventDefault();
    if (await add(null, title)) setTitle("");
  }

  const message = saveError ?? errors.title ?? errors.form ?? null;

  return (
    <section className="panel" aria-labelledby="tasks-heading">
      <div className="section-head">
        <h2 id="tasks-heading">Tasks</h2>
      </div>
      <p className="quiet">List every task on this project. Mark the one that has to finish before the project can move forward.</p>
      <form className="task-add" onSubmit={onAddRoot}>
        <label className="sr-only" htmlFor="new-task">
          New task
        </label>
        <input id="new-task" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a task" />
        <button type="submit">Add task</button>
      </form>
      <FormAlert message={message} />
      {roots.length === 0 ? <p className="quiet">No tasks yet.</p> : null}
      <ul className="task-list">
        {roots.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            subtasks={tasks.filter((item) => item.parentId === task.id)}
            adding={addingUnder === task.id}
            onAddChild={() => setAddingUnder(task.id)}
            onCancelChild={() => setAddingUnder(null)}
            onCreateChild={async (value) => {
              if (await add(task.id, value)) setAddingUnder(null);
            }}
          />
        ))}
      </ul>
    </section>
  );
}

function TaskItem({
  task,
  subtasks,
  adding,
  onAddChild,
  onCancelChild,
  onCreateChild,
  nested = false,
}: {
  task: ProjectTask;
  subtasks: ProjectTask[];
  adding: boolean;
  onAddChild: () => void;
  onCancelChild: () => void;
  onCreateChild: (title: string) => Promise<void>;
  nested?: boolean;
}) {
  const { commit } = useStore();
  const [childTitle, setChildTitle] = useState("");
  const openBlocker = task.blocker && !task.done;

  async function patch(body: { done?: boolean; blocker?: boolean }) {
    await commit((current) => updateProjectTask(current, task.id, body, liveIds()), {
      method: "PATCH",
      path: `/api/tasks/${task.id}`,
      body,
    });
  }

  async function remove() {
    await commit((current) => removeProjectTask(current, task.id, liveIds()), {
      method: "DELETE",
      path: `/api/tasks/${task.id}`,
    });
  }

  async function submitChild(event: FormEvent) {
    event.preventDefault();
    await onCreateChild(childTitle);
    setChildTitle("");
  }

  return (
    <li className={openBlocker ? "task-item is-blocker" : "task-item"}>
      <div className="task-row">
        <input
          type="checkbox"
          checked={task.done}
          aria-label={`Done: ${task.title}`}
          onChange={() => void patch({ done: !task.done })}
        />
        <span className={task.done ? "task-title is-done" : "task-title"}>{task.title}</span>
        {openBlocker ? <span className="blocker-pill">Blocker</span> : null}
        <span className="task-actions">
          {!task.done ? (
            <button type="button" className="text-action" aria-pressed={openBlocker} onClick={() => void patch({ blocker: !task.blocker })}>
              {openBlocker ? "Clear blocker" : "Mark as blocker"}
            </button>
          ) : null}
          {!nested ? (
            <button type="button" className="text-action" onClick={onAddChild}>
              Add subtask
            </button>
          ) : null}
          <button type="button" className="text-action" onClick={() => void remove()}>
            Remove
          </button>
        </span>
      </div>
      {subtasks.length > 0 ? (
        <ul className="task-list task-children">
          {subtasks.map((child) => (
            <TaskItem
              key={child.id}
              task={child}
              subtasks={[]}
              nested
              adding={false}
              onAddChild={() => undefined}
              onCancelChild={() => undefined}
              onCreateChild={async () => undefined}
            />
          ))}
        </ul>
      ) : null}
      {adding ? (
        <form className="task-add task-child-add" onSubmit={submitChild}>
          <label className="sr-only" htmlFor={`subtask-${task.id}`}>
            Subtask of {task.title}
          </label>
          <input
            id={`subtask-${task.id}`}
            value={childTitle}
            onChange={(event) => setChildTitle(event.target.value)}
            placeholder="Subtask"
            autoFocus
          />
          <button type="submit">Add</button>
          <button type="button" className="ghost" onClick={onCancelChild}>
            Cancel
          </button>
        </form>
      ) : null}
    </li>
  );
}
