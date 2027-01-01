// Sends a visitor's answers to a Wix Forms form, so they land in the Wix dashboard.
import { spamMarkers } from './content';
import { getForm, wixFetch, type Raw } from './wix';

const SUBMISSIONS = '/form-submission-service/v4/submissions';
export const inputOf = (field: Raw) => field.inputOptions as Raw | undefined;
export const componentOf = (input: Raw): Raw =>
  input.stringOptions ?? input.arrayOptions ?? input.booleanOptions ?? input.numberOptions ?? input.wixFileOptions ?? {};
/** The label, choices and help text, whatever the field type. */
export const settingsOf = (input: Raw): Raw => {
  const c = componentOf(input);
  const key = Object.keys(c).find((k) => k.endsWith('Options') && c[k]?.label !== undefined);
  return key ? c[key] : {};
};

/** A hidden question that Wix brings in after a certain answer ("If ... is ..., show ..."): which answers, and whether it must then be filled in. */
export function revealOf(form: Raw, field: Raw): { when: { target: string; value: string }[]; required: boolean } | undefined {
  const changes = (rule: Raw) => ((rule.overrides ?? []) as Raw[]).map((o) => o.fieldOptions ?? {}).filter((o) => o.fieldId === field.id);
  const rules = ((form.formRules ?? []) as Raw[]).filter((r) => changes(r).some((o) => o.hiddenOptions?.hidden === false));
  const when = rules.flatMap((r) => (r.expression?.or?.conditions ?? []) as Raw[]).map((c) => c.condition)
    .filter((c) => c?.operator === 'EQUAL').map((c) => ({ target: String(c.target), value: String(c.value) }));
  return when.length ? { when, required: rules.some((r) => changes(r).some((o) => o.requiredOptions?.required)) } : undefined;
}

async function upload(formId: string, file: File) {
  const fileType = file.type || 'application/octet-stream';
  const { uploadUrl } = await wixFetch('POST', `${SUBMISSIONS}/media-upload-url`, { formId, filename: file.name, mimeType: fileType });
  const put = await fetch(`${uploadUrl}?filename=${encodeURIComponent(file.name)}`, { method: 'PUT', headers: { 'Content-Type': fileType }, body: file });
  if (!put.ok) throw new Error(`Upload failed: ${put.status}`);
  const done = ((await put.json().catch(() => ({}))) as Raw).file ?? {};
  return { fileId: String(done.id ?? 'uploaded'), displayName: String(done.displayName ?? file.name), fileType, ...(done.url ? { url: done.url } : {}) };
}

/** What a button on the site was for. Put at the top of the message, so it shows in the Wix dashboard. */
const TOPICS: Record<string, string> = { 'website-call': 'WEBSITE CALL REQUEST', podcast: 'PODCAST REQUEST' };

/** Signs that a person didn't write this. The message still goes through, marked, so a real one is never lost. */
async function spamReason(data: FormData) {
  const text = [...data].filter(([name]) => !name.startsWith('_')).map(([, v]) => String(v)).join('\n').toLowerCase();
  if ((await spamMarkers()).some((m) => text.includes(m))) return 'it follows the hidden note for AI, or uses the trap email';
  const shown = Number(data.get('_shown'));
  if (shown && Date.now() - shown < 3000) return 'it was sent within 3 seconds of opening the page';
}

export async function submitForm(formId: string, data: FormData): Promise<Raw> {
  const form = await getForm(formId);
  if (form.enabled === false) throw new Error('This form is closed');
  const submissions: Raw = {};
  for (const field of form.formFields as Raw[]) {
    const input = inputOf(field);
    if (!input) continue;
    if (field.hidden && !revealOf(form, field)?.when.some((c) => data.getAll(c.target).includes(c.value))) continue;
    const values = data.getAll(input.target);
    if (input.inputType === 'WIX_FILE') {
      const files = values.filter((v): v is File => v instanceof File && v.size > 0);
      if (files.length) submissions[input.target] = await Promise.all(files.map((f) => upload(formId, f)));
      continue;
    }
    const words = values.map((v) => String(v).trim()).filter(Boolean);
    if (!words.length) continue;
    submissions[input.target] = input.inputType === 'ARRAY' ? words
      : input.inputType === 'BOOLEAN' ? true
      : input.inputType === 'NUMBER' ? Number(words[0]) : words[0];
  }
  const topic = TOPICS[String(data.get('_topic'))];
  const spam = await spamReason(data);
  const box = ['message', 'anything_else'].find((name) => (form.formFields as Raw[]).some((f) => inputOf(f)?.target === name));
  if (box) submissions[box] = [spam && `POSSIBLE SPAM: ${spam}`, topic, submissions[box]].filter(Boolean).join('\n\n') || undefined;
  // Without a status Wix leaves it PENDING: it answers "fine", never shows it in the dashboard, and later deletes it.
  await wixFetch('POST', SUBMISSIONS, { submission: { formId, status: 'CONFIRMED', submissions } });
  return form;
}
