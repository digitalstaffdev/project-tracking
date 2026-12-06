import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createDeal, liveIds } from "../mutations";
import { useStore } from "../store";
import { Dialog, FieldError, FormAlert } from "./Dialog";
import type { FieldErrors } from "../validation";

export function CreateDealDialog({ onClose }: { onClose: () => void }) {
  const { commit } = useStore();
  const navigate = useNavigate();
  const titleId = useId();
  const companyId = useId();
  const titleErrorId = useId();
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const lock = useRef(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    const result = await commit(
      (current) => createDeal(current, { title, company }, liveIds()),
      { method: "POST", path: "/api/deals", body: { title, company } },
    );
    if (!result.ok) {
      lock.current = false;
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return;
    }
    if (result.createdId) navigate(`/deals/${result.createdId}`);
    else onClose();
  }

  return (
    <Dialog title="Add deal" onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <p className="quiet">New deals start at stage New. Add a next step, contacts, and notes after saving.</p>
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
