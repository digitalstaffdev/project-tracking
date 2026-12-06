import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { liveIds, updateDealDetails } from "../mutations";
import { isActiveStage, STAGE_LABEL, STAGE_ORDER } from "../stages";
import { useStore } from "../store";
import type { Deal, Owner } from "../types";
import type { FieldErrors } from "../validation";
import { Dialog, FieldError, FormAlert } from "./Dialog";

export function EditDealDialog({ deal, onClose }: { deal: Deal; onClose: () => void }) {
  const { data, commit } = useStore();
  const titleId = useId();
  const companyId = useId();
  const stageId = useId();
  const noteId = useId();
  const actionId = useId();
  const dateId = useId();
  const titleErrorId = useId();
  const actionErrorId = useId();
  const ownerErrorId = useId();
  const dateErrorId = useId();
  const descriptionId = useId();
  const startId = useId();
  const projectDueId = useId();
  const responsibleId = useId();
  const currentTaskId = useId();
  const nextTaskId = useId();
  const taskDueId = useId();
  const [title, setTitle] = useState(deal.title);
  const [company, setCompany] = useState(deal.company ?? "");
  const [description, setDescription] = useState(deal.description ?? "");
  const [startDate, setStartDate] = useState(deal.startDate ?? "");
  const [projectDueDate, setProjectDueDate] = useState(deal.projectDueDate ?? "");
  const [assigneeId, setAssigneeId] = useState(deal.assigneeId ?? "");
  const [currentTask, setCurrentTask] = useState(deal.nextAction ?? "");
  const [nextTask, setNextTask] = useState(deal.nextTask ?? "");
  const [taskDueDate, setTaskDueDate] = useState(deal.taskDueDate ?? deal.dueDate ?? "");
  const [stage, setStage] = useState(deal.stage);
  const [note, setNote] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [owner, setOwner] = useState<"" | Owner>("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const lock = useRef(false);

  const stageChanged = stage !== deal.stage;
  const reopening = isActiveStage(stage) && !isActiveStage(deal.stage);
  const clearsStep = !isActiveStage(stage) && Boolean(deal.nextAction || deal.nextActionOwner || deal.dueDate);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    const stayingActive = isActiveStage(stage) && isActiveStage(deal.stage);
    const details = {
      title,
      company,
      stage,
      note,
      nextAction,
      nextActionOwner: owner,
      dueDate,
      description,
      startDate,
      projectDueDate,
      assigneeId,
      nextTask,
      ...(stayingActive ? { currentTask, taskDueDate } : {}),
    };
    const result = await commit(
      (current) => updateDealDetails(current, deal.id, details, liveIds()),
      { method: "PATCH", path: `/api/deals/${deal.id}`, body: details },
    );
    if (!result.ok) {
      lock.current = false;
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return;
    }
    onClose();
  }

  return (
    <Dialog title="Edit deal" onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <div className="field">
          <label htmlFor={titleId}>Project name</label>
          <input
            id={titleId}
            autoFocus
            value={title}
            autoComplete="off"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? titleErrorId : undefined}
            onChange={(event) => setTitle(event.target.value)}
          />
          <FieldError id={titleErrorId} message={errors.title} />
        </div>
        <div className="field">
          <label htmlFor={companyId}>Client</label>
          <input id={companyId} value={company} autoComplete="organization" onChange={(event) => setCompany(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={descriptionId}>Project description</label>
          <textarea id={descriptionId} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={startId}>Start date</label>
          <input id={startId} type="date" value={startDate} aria-invalid={Boolean(errors.startDate)} onChange={(event) => setStartDate(event.target.value)} />
          <FieldError id={`${startId}-error`} message={errors.startDate} />
        </div>
        <div className="field">
          <label htmlFor={projectDueId}>Project due date</label>
          <input id={projectDueId} type="date" value={projectDueDate} aria-invalid={Boolean(errors.projectDueDate)} onChange={(event) => setProjectDueDate(event.target.value)} />
          <FieldError id={`${projectDueId}-error`} message={errors.projectDueDate} />
        </div>
        <div className="field">
          <label htmlFor={responsibleId}>Assignee</label>
          <select
            id={responsibleId}
            value={assigneeId}
            aria-invalid={Boolean(errors.assigneeId)}
            onChange={(event) => setAssigneeId(event.target.value)}
          >
            <option value="">Unassigned</option>
            {data.users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
          <FieldError id={`${responsibleId}-error`} message={errors.assigneeId} />
          <p className="quiet">Assignees are the people who can sign in. Texts go out 5, 3, and 1 day before the due date, then daily once it is overdue.</p>
        </div>
        {isActiveStage(stage) && !reopening ? (
          <>
            <div className="field">
              <label htmlFor={currentTaskId}>Current task</label>
              <input id={currentTaskId} value={currentTask} onChange={(event) => setCurrentTask(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={nextTaskId}>Next task</label>
              <input id={nextTaskId} value={nextTask} onChange={(event) => setNextTask(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={taskDueId}>Current task due date</label>
              <input id={taskDueId} type="date" value={taskDueDate} aria-invalid={Boolean(errors.taskDueDate)} onChange={(event) => setTaskDueDate(event.target.value)} />
              <FieldError id={`${taskDueId}-error`} message={errors.taskDueDate} />
            </div>
          </>
        ) : (
          <div className="field">
            <label htmlFor={nextTaskId}>Next task</label>
            <input id={nextTaskId} value={nextTask} onChange={(event) => setNextTask(event.target.value)} />
          </div>
        )}
        <div className="field">
          <label htmlFor={stageId}>Stage</label>
          <select id={stageId} value={stage} onChange={(event) => setStage(event.target.value as typeof stage)}>
            {STAGE_ORDER.map((item) => (
              <option key={item} value={item}>
                {STAGE_LABEL[item]}
              </option>
            ))}
          </select>
        </div>
        {clearsStep ? (
          <p className="warning">
            {`Saving will clear the current next action${deal.nextAction ? ` "${deal.nextAction}"` : ""}, who owns it, and its due date. Contacts and existing notes stay.`}
          </p>
        ) : null}
        {reopening ? (
          <div className="reopen">
            <p className="quiet">Add a new next step now, or leave it blank. The previous owner and due date are not brought back.</p>
            <div className="field">
              <label htmlFor={actionId}>Next action</label>
              <input
                id={actionId}
                value={nextAction}
                aria-invalid={Boolean(errors.nextAction)}
                aria-describedby={errors.nextAction ? actionErrorId : undefined}
                onChange={(event) => setNextAction(event.target.value)}
              />
              <FieldError id={actionErrorId} message={errors.nextAction} />
            </div>
            <fieldset className="field">
              <legend>Ball in court</legend>
              <label className="choice">
                <input type="radio" name="reopen-owner" checked={owner === "us"} onChange={() => setOwner("us")} />
                Us
              </label>
              <label className="choice">
                <input type="radio" name="reopen-owner" checked={owner === "them"} onChange={() => setOwner("them")} />
                Them
              </label>
              <FieldError id={ownerErrorId} message={errors.nextActionOwner} />
            </fieldset>
            {owner === "us" ? (
              <div className="field">
                <label htmlFor={dateId}>Due date</label>
                <input
                  id={dateId}
                  type="date"
                  value={dueDate}
                  aria-invalid={Boolean(errors.dueDate)}
                  aria-describedby={errors.dueDate ? dateErrorId : undefined}
                  onChange={(event) => setDueDate(event.target.value)}
                />
                <FieldError id={dateErrorId} message={errors.dueDate} />
              </div>
            ) : null}
          </div>
        ) : null}
        {stageChanged ? (
          <div className="field">
            <label htmlFor={noteId}>Note about this change</label>
            <textarea id={noteId} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
            <p className="quiet">Optional. Saved with the stage change.</p>
          </div>
        ) : null}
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
