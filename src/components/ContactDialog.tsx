import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { addContact, liveIds, updateContact } from "../mutations";
import { useStore } from "../store";
import type { Contact } from "../types";
import type { FieldErrors } from "../validation";
import { Dialog, FieldError, FormAlert } from "./Dialog";

export function ContactDialog({
  dealId,
  contact,
  onClose,
}: {
  dealId: string;
  contact: Contact | null;
  onClose: () => void;
}) {
  const { commit } = useStore();
  const nameId = useId();
  const roleId = useId();
  const emailId = useId();
  const phoneId = useId();
  const nameErrorId = useId();
  const emailErrorId = useId();
  const [name, setName] = useState(contact?.name ?? "");
  const [role, setRole] = useState(contact?.role ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const lock = useRef(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    const input = { name, role, email, phone };
    const result = await commit(
      (current) =>
        contact ? updateContact(current, contact.id, input, liveIds()) : addContact(current, dealId, input, liveIds()),
      contact
        ? { method: "PATCH", path: `/api/contacts/${contact.id}`, body: input }
        : { method: "POST", path: `/api/deals/${dealId}/contacts`, body: input },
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
    <Dialog title={contact ? "Edit contact" : "Add contact"} onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
        <FormAlert message={saveError ?? errors.form} />
        <div className="field">
          <label htmlFor={nameId}>Name</label>
          <input
            id={nameId}
            autoFocus
            value={name}
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? nameErrorId : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          <FieldError id={nameErrorId} message={errors.name} />
        </div>
        <div className="field">
          <label htmlFor={roleId}>Role</label>
          <input id={roleId} value={role} onChange={(event) => setRole(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={emailId}>Email</label>
          <input
            id={emailId}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? emailErrorId : undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
          <FieldError id={emailErrorId} message={errors.email} />
        </div>
        <div className="field">
          <label htmlFor={phoneId}>Phone</label>
          <input id={phoneId} type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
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
