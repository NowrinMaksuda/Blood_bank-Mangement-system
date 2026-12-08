// One generic form used for every "new" and "edit" page.
//   load()        optional, fetches what the form needs (the record, dropdown lists)
//   buildFields() turns the loaded data into a list of fields
//   save(values)  calls the API
import { useEffect, useState } from "react";
import { navigate } from "./router.jsx";
import { Head, PasswordInput, useApp } from "./ui.jsx";

export default function FormPage({ title, note, back, load, buildFields, save, afterSave }) {
  const { act } = useApp();
  const [fields, setFields] = useState(null);
  const [values, setValues] = useState({});
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = load ? await load() : {};
        const fs = buildFields(data);
        if (!alive) return;
        setValues(Object.fromEntries(fs.map((f) => [f.name, f.value ?? ""])));
        setFields(fs);
      } catch (e) { if (alive) setError(e.message); }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <div className="flash error">{error}</div>;
  if (!fields) return <p className="muted">Loading...</p>;

  const submit = async (e) => {
    e.preventDefault();
    const ok = await act(() => save(values));
    if (ok) navigate(afterSave ? afterSave : back);
  };
  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  return (
    <>
      <h1>{title}</h1>
      <div className="card formcard" style={{ marginTop: 14 }}>
        {note && <p className="note">{note}</p>}
        <form onSubmit={submit}>
          {fields.map((f) => (
            <label key={f.name}>{f.label}
              {f.type === "select" ? (
                <select value={values[f.name]} onChange={set(f.name)} required={f.required !== false}>
                  {f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              ) : f.type === "textarea" ? (
                <textarea value={values[f.name]} onChange={set(f.name)} required={f.required !== false} />
              ) : f.type === "password" ? (
                <PasswordInput value={values[f.name]} onChange={set(f.name)} required={f.required !== false} minLength={6} autoComplete="new-password" />
              ) : (
                <input type={f.type || "text"} value={values[f.name]} onChange={set(f.name)} required={f.required !== false}
                  min={f.min} max={f.max} step={f.step} />
              )}
            </label>
          ))}
          <div className="form-actions"><button>Save</button> <a className="btn ghost" href={"#" + back}>Cancel</a></div>
        </form>
      </div>
    </>
  );
}
