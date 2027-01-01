import type { APIRoute } from 'astro';
import { addToCart, checkoutUrl, planUrl, setQuantity } from '../../lib/cart';

export const POST: APIRoute = async ({ request, cookies, redirect, url }) => {
  const data = await request.formData();
  const value = (k: string) => String(data.get(k) ?? '');
  const quantity = Math.min(99, Math.max(0, Math.floor(Number(data.get('quantity') ?? 1)) || 0));
  const origin = import.meta.env.PROD ? `https://${url.host}` : url.origin;
  try {
    switch (value('action')) {
      case 'add': {
        const text = Object.fromEntries([...data].filter(([k]) => k.startsWith('text:')).map(([k, v]) => [k.slice(5), String(v).trim()]));
        await addToCart(cookies, value('product'), quantity || 1, text);
        break;
      }
      case 'update': await setQuantity(cookies, value('line'), quantity); break;
      case 'remove': await setQuantity(cookies, value('line'), 0); break;
      case 'checkout': return redirect(await checkoutUrl(cookies, origin), 303);
      case 'plan': return redirect(await planUrl(value('plan'), origin), 303);
    }
  } catch (e) {
    console.error('basket', value('action'), e);
    return redirect('/cart-page?problem=1', 303);
  }
  return redirect('/cart-page', 303);
};
