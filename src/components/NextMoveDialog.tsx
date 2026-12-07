import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { liveIds, updateNextMove } from "../mutations";
import { hasNextAction } from "../queries";
import { useStore } from "../store";
import type { Deal, Owner } from "../types";
import type { FieldErrors } from "../validation";
import { Dialog, FieldError, FormAlert } from "./Dialog";

export function NextMoveDialog({ deal, onClose }: { deal: Deal; onClose: () => void }) {
  const { commit, data } = useStore();
  const actionId = useId();
  const dateId = useId();
  const personId = useId();
  const actionErrorId = useId();
  const ownerErrorId = useId();
  const dateErrorId = useId();
  const personErrorId = useId();
  const [nextAction, setNextAction] = useState(deal.nextAction ?? "");
  const [owner, setOwner] = useState<"" | Owner>(deal.nextActionOwner ?? "");
  const [assigneeId, setAssigneeId] = useState(deal.assigneeId ?? "");
  const [dueDate, setDueDate] = useState(deal.dueDate ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const lock = useRef(false);

  async function save(input: { nextAction: string; nextActionOwner: "" | Owner; dueDate: string; assigneeId: string }) {
    if (lock.current) return;
    lock.current = true;
    const result = await commit((current) => updateNextMove(current, deal.id, input, liveIds()), {
      method: "PUT",
      path: `/api/deals/${deal.id}/next-move`,
      body: input,
    });
    if (!result.ok) {
      lock.current = false;
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return;
    }
    onClose();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save({ nextAction, nextActionOwner: owner, dueDate, assigneeId: owner === "us" ? assigneeId : "" });
  }

  return (
    <Dialog title={hasNextAction(deal) ? "Edit next step" : "Add next step"} onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <div className="field">
          <label htmlFor={actionId}>Next action</label>
          <input
            id={actionId}
            autoFocus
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
            <input type="radio" name="owner" checked={owner === "us"} onChange={() => setOwner("us")} />
            Us
          </label>
          <label className="choice">
            <input type="radio" name="owner" checked={owner === "them"} onChange={() => setOwner("them")} />
            Them
          </label>
          <FieldError id={ownerErrorId} message={errors.nextActionOwner} />
        </fieldset>
        {owner === "us" ? (
          <div className="field">
            <label htmlFor={personId}>Assignee</label>
            <select
              id={personId}
              value={assigneeId}
              aria-invalid={Boolean(errors.assigneeId)}
              aria-describedby={errors.assigneeId ? personErrorId : undefined}
              onChange={(event) => setAssigneeId(event.target.value)}
            >
              <option value="">Choose a person</option>
              {data.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
            <FieldError id={personErrorId} message={errors.assigneeId} />
          </div>
        ) : null}
        {owner === "them" && dueDate ? (
          <p className="quiet">Saving will clear the due date. Due dates are only kept when the ball is in our court.</p>
        ) : null}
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
            <p className="quiet">Optional. A date is only kept when the ball is in our court. Switching to Them clears it on save.</p>
            <FieldError id={dateErrorId} message={errors.dueDate} />
          </div>
        ) : null}
        <div className="actions">
          <button className="primary" type="submit">
            Save
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          {hasNextAction(deal) ? (
            <button type="button" onClick={() => save({ nextAction: "", nextActionOwner: "", dueDate: "", assigneeId: "" })}>
              Clear next step
            </button>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}
