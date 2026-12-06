import { useId, useState } from "react";
import type { FormEvent } from "react";
import { liveIds, saveTeamMember } from "../mutations";
import { useStore } from "../store";
import { FieldError, FormAlert } from "./Dialog";
import type { FieldErrors } from "../validation";

export function ReminderPanel() {
  const { data, commit } = useStore();
  const nameId = useId();
  const phoneId = useId();
  const [name, setName] = useState("Kenny");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = await commit(
      (current) => saveTeamMember(current, { name, phone }, liveIds()),
      { method: "POST", path: "/api/team", body: { name, phone } },
    );
    if (!result.ok) {
      setErrors(result.errors ?? {});
      setSaveError(result.message ?? null);
      return;
    }
    setPhone("");
    setErrors({});
    setSaveError(null);
  }

  return (
    <section className="panel reminder-panel" aria-labelledby="reminder-heading">
      <h2 id="reminder-heading">Text reminders</h2>
      <p className="quiet">
        Every other morning, the person responsible for an active project gets a text with the current task, the next task, and the due date. Client reminders use the contact number on the project.
      </p>
      <ul className="team-list">
        {data.teamMembers.length === 0 ? <li className="quiet">No team numbers yet.</li> : null}
        {data.teamMembers.map((member) => (
          <li key={member.id}>
            <strong>{member.name}</strong>
            <span>{member.phone ?? "No mobile number yet"}</span>
          </li>
        ))}
      </ul>
      <form className="form reminder-form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <div className="field">
          <label htmlFor={nameId}>Name</label>
          <input id={nameId} value={name} onChange={(event) => setName(event.target.value)} />
          <FieldError id={`${nameId}-error`} message={errors.name} />
        </div>
        <div className="field">
          <label htmlFor={phoneId}>Mobile number</label>
          <input id={phoneId} value={phone} inputMode="tel" autoComplete="tel" onChange={(event) => setPhone(event.target.value)} />
          <FieldError id={`${phoneId}-error`} message={errors.phone} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">
            Save number
          </button>
        </div>
      </form>
    </section>
  );
}
