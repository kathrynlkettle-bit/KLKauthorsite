// The basket lives in Wix. Each shopper's Wix visitor token is kept in an http-only cookie.
import type { AstroCookies } from 'astro';
import { mintTokens, wixFetch, WixError, type Raw } from './wix';

const CART = '/ecom/v2/carts/current';
const STORES_APP = '215238eb-22a5-4c36-9e7b-e7c08025e04e';
const opts = { path: '/', sameSite: 'lax', secure: import.meta.env.PROD, maxAge: 60 * 60 * 24 * 60 } as const;

async function shopper(cookies: AstroCookies): Promise<string> {
  const saved = cookies.get('klk_shopper')?.value;
  const tokens = saved ? await mintTokens(saved).catch(() => mintTokens()) : await mintTokens();
  cookies.set('klk_shopper', tokens.refresh, { ...opts, httpOnly: true });
  return tokens.access;
}

export interface CartView { id: string; count: number; total: string; lines: { id: string; name: string; quantity: number; price: string; image?: string; notes: string[] }[] }

const word = (t: any): string => (typeof t === 'string' ? t : t?.translated ?? t?.original ?? '');

async function view(cookies: AstroCookies, cart: Raw | null, token: string): Promise<CartView> {
  const currency = cart?.customerInfo?.currencyCode ?? cart?.businessInfo?.currencyCode ?? 'GBP';
  const money = (m: Raw | undefined) => {
    const n = m?.convertedAmount ?? m?.amount;
    return n == null ? '' : new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(Number(n));
  };
  const lines = ((cart?.lineItems ?? []) as Raw[]).map((l) => ({
    id: l.id as string,
    name: word(l.name),
    quantity: (l.quantityInfo?.confirmedQuantity ?? 0) as number,
    price: money(l.pricing?.totalPrice),
    image: (l.attributes?.image?.url ?? l.attributes?.image?.id ?? l.attributes?.image) as string | undefined,
    notes: ((l.attributes?.descriptionLines ?? []) as Raw[]).map((d) => `${word(d.name)}: ${word(d.plainText)}`),
  }));
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  let total = '';
  if (count) {
    const estimate = await wixFetch('POST', `${CART}/estimate`, { calculateTax: true, calculateAdditionalFees: true }, token).catch(() => null);
    total = money(estimate?.summary?.priceSummary?.total);
  }
  // Read by the basket icon in the header, so other pages needn't ask Wix.
  cookies.set('klk_basket', String(count), opts);
  return { id: cart?.id ?? '', count, total, lines };
}

const current = (token: string) =>
  wixFetch('GET', CART, undefined, token).then((r) => r.cart as Raw).catch((e) => {
    if (e instanceof WixError && e.status === 404) return null;
    throw e;
  });

export async function getCart(cookies: AstroCookies): Promise<CartView> {
  if (!cookies.get('klk_shopper')) return { id: '', count: 0, total: '', lines: [] };
  const token = await shopper(cookies);
  return view(cookies, await current(token), token);
}

export async function addToCart(cookies: AstroCookies, productId: string, quantity: number, customTextFields: Record<string, string>) {
  const token = await shopper(cookies);
  const options = Object.keys(customTextFields).length ? { options: { customTextFields } } : {};
  const { cart } = await wixFetch('POST', `${CART}/add-line-items`, {
    catalogItems: [{ quantity, catalogReference: { appId: STORES_APP, catalogItemId: productId, ...options } }],
  }, token);
  // Wix answers 200 even when it refuses a line, so look for it.
  if (!(cart?.lineItems ?? []).some((l: Raw) => l.source?.catalogReference?.catalogItemId === productId)) throw new Error('Wix refused the line');
  return view(cookies, cart, token);
}

export async function setQuantity(cookies: AstroCookies, lineItemId: string, quantity: number) {
  const token = await shopper(cookies);
  const { cart } = quantity > 0
    ? await wixFetch('POST', `${CART}/update-line-items`, { lineItems: [{ lineItemId, quantity: { newQuantity: quantity } }] }, token)
    : await wixFetch('POST', `${CART}/remove-line-items`, { lineItemIds: [lineItemId] }, token);
  return view(cookies, cart, token);
}

async function redirectSession(body: Raw, token?: string): Promise<string> {
  const res = await wixFetch('POST', '/headless/v1/redirect-session', body, token);
  if (!res.redirectSession?.fullUrl) throw new Error('Wix returned no checkout address');
  return res.redirectSession.fullUrl;
}

/** The Wix-hosted checkout for this shopper's basket. */
export async function checkoutUrl(cookies: AstroCookies, origin: string) {
  const token = await shopper(cookies);
  const cart = await current(token);
  if (!cart?.lineItems?.length) return '/cart-page';
  return redirectSession({ ecomCheckout: { checkoutId: cart.id }, callbacks: { postFlowUrl: `${origin}/`, thankYouPageUrl: `${origin}/order-complete` } }, token);
}

/** The Wix-hosted sign-in and payment for a pricing plan. */
export const planUrl = (planId: string, origin: string) =>
  redirectSession({ paidPlansCheckout: { planId }, callbacks: { postFlowUrl: `${origin}/pricing-plans/plans-pricing` } });
