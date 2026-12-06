import { useId, useState } from "react";
import type { FormEvent } from "react";
import { saveUserPhone } from "../mutations";
import { useStore } from "../store";
import { FieldError, FormAlert } from "./Dialog";
import type { FieldErrors } from "../validation";

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (national.length !== 10) return phone;
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
}

export function ReminderPanel() {
  const { data, commit } = useStore();
  const personId = useId();
  const phoneId = useId();
  const [userId, setUserId] = useState(data.users[0]?.id ?? "");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const selected = userId || data.users[0]?.id || "";

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const result = await commit(
      (current) => saveUserPhone(current, selected, phone),
      { method: "PATCH", path: `/api/users/${selected}`, body: { phone } },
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
    <section className="reminder-menu" aria-labelledby="reminder-heading">
      <h2 id="reminder-heading">Text reminders</h2>
      <p className="quiet">The assignee gets one text covering every active project that is 5, 3, or 1 day from its due date. Once a project is a day overdue, it stays in that daily text.</p>
      <ul className="team-list">
        {data.users.length === 0 ? <li className="quiet">No sign-in accounts yet.</li> : null}
        {data.users.map((user) => (
          <li key={user.id}>
            <strong>{user.name}</strong>
            <span>{user.phone ? formatPhone(user.phone) : "No mobile number yet"}</span>
          </li>
        ))}
      </ul>
      {data.users.length > 0 ? (
        <form className="form reminder-form" onSubmit={onSubmit}>
          <FormAlert message={saveError ?? errors.form} />
          <div className="field">
            <label htmlFor={personId}>Person</label>
            <select id={personId} value={selected} onChange={(event) => setUserId(event.target.value)}>
              {data.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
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
      ) : null}
    </section>
  );
}
