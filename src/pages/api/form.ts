import type { APIRoute } from 'astro';
import { submitForm } from '../../lib/forms';
import { FORMS, WixError } from '../../lib/wix';

const local = (path: string) => (/^\/(?!\/)/.test(path) ? path : '/');

export const POST: APIRoute = async ({ request, redirect }) => {
  const data = await request.formData();
  const id = String(data.get('_form'));
  const back = local(String(data.get('_back') ?? '/'));
  const wantsJson = request.headers.get('accept')?.includes('application/json');
  const fail = (message: string, status: number) =>
    wantsJson ? Response.json({ message }, { status }) : redirect(`${back}?problem=${id}#form-${id}`, 303);

  if (!Object.values(FORMS).includes(id)) return fail('Unknown form', 404);
  // People never see this box; only bots fill it in.
  if (data.get('_website')) return wantsJson ? Response.json({ ok: true }) : redirect(back, 303);
  try {
    await submitForm(id, data);
  } catch (e) {
    console.error('form', id, e instanceof WixError ? [e.status, e.message] : e);
    const rejected = e instanceof WixError && e.status === 400;
    return fail(rejected ? 'Please check your answers and try again.' : 'Sorry, that didn’t send. Please try again in a minute.', rejected ? 400 : 502);
  }
  const next = data.get('_next') ? local(String(data.get('_next'))) : undefined;
  if (wantsJson) return Response.json({ ok: true, next });
  return redirect(next ?? `${back}?sent=${id}#form-${id}`, 303);
};
