import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { liveIds, updateDealDetails } from "../mutations";
import { isActiveStage, STAGE_LABEL, STAGE_ORDER } from "../stages";
import { useStore } from "../store";
import type { Deal, Owner } from "../types";
import type { FieldErrors } from "../validation";
import { Dialog, FieldError, FormAlert } from "./Dialog";

export function EditDealDialog({ deal, onClose }: { deal: Deal; onClose: () => void }) {
  const { commit } = useStore();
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
  const [title, setTitle] = useState(deal.title);
  const [company, setCompany] = useState(deal.company ?? "");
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
    const result = await commit(
      (current) =>
        updateDealDetails(
          current,
          deal.id,
          { title, company, stage, note, nextAction, nextActionOwner: owner, dueDate },
          liveIds(),
        ),
      {
        method: "PATCH",
        path: `/api/deals/${deal.id}`,
        body: { title, company, stage, note, nextAction, nextActionOwner: owner, dueDate },
      },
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
          <label htmlFor={titleId}>Deal title</label>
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
          <label htmlFor={companyId}>Company</label>
          <input id={companyId} value={company} autoComplete="organization" onChange={(event) => setCompany(event.target.value)} />
        </div>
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
