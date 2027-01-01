// Turns the rich text Wix stores (blog posts, event descriptions, form notes) into HTML.
import { img, type Raw } from './wix';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const safeUrl = (u: unknown) => (/^(https?:|mailto:|tel:|\/|#)/i.test(String(u ?? '')) ? esc(String(u).replace(/^https?:\/\/www\.klkettle\.com(?=\/|$)/, '') || '/') : '#');
const media = (src: Raw | undefined, width = 1480) => {
  const ref: string = src?.url ?? src?.id ?? '';
  return ref.startsWith('http') && !ref.includes('wixstatic') ? ref : img(ref.replace(/^media\//, ''), width);
};

function text(node: Raw): string {
  let out = esc(node.textData?.text).replace(/\n/g, '<br>');
  for (const d of (node.textData?.decorations ?? []) as Raw[]) {
    if (d.type === 'BOLD' && (d.fontWeightValue ?? 700) >= 600) out = `<strong>${out}</strong>`;
    if (d.type === 'ITALIC' && d.italicData !== false) out = `<em>${out}</em>`;
    if (d.type === 'UNDERLINE' && d.underlineData !== false) out = `<u>${out}</u>`;
    if (d.type === 'STRIKETHROUGH') out = `<s>${out}</s>`;
    if (d.type === 'FONT_SIZE') out = `<span style="font-size:${Number(d.fontSizeData?.value) || 18}px;line-height:1.3">${out}</span>`;
    if (d.type === 'COLOR' && /^[#\w(),.\s%]+$/.test(d.colorData?.foreground ?? '')) out = `<span style="color:${d.colorData.foreground}">${out}</span>`;
  }
  const link = (node.textData?.decorations ?? []).find((d: Raw) => d.type === 'LINK')?.linkData?.link;
  if (link?.url) out = `<a href="${safeUrl(link.url)}"${link.target === 'BLANK' ? ' target="_blank" rel="noopener"' : ''}>${out}</a>`;
  return out;
}

function embed(url: string): string {
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{6,})/)?.[1];
  if (yt) return `<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="Video" loading="lazy" allowfullscreen></iframe></div>`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/)?.[1];
  if (vimeo) return `<div class="embed"><iframe src="https://player.vimeo.com/video/${vimeo}" title="Video" loading="lazy" allowfullscreen></iframe></div>`;
  return `<p><a href="${safeUrl(url)}">${esc(url)}</a></p>`;
}

function render(node: Raw): string {
  const inner = () => ((node.nodes ?? []) as Raw[]).map(render).join('');
  const align = (node.paragraphData ?? node.headingData)?.textStyle?.textAlignment;
  const style = align && align !== 'AUTO' ? ` style="text-align:${esc(align.toLowerCase())}"` : '';
  switch (node.type) {
    case 'TEXT': return text(node);
    case 'PARAGRAPH': return `<p${style}>${inner() || '<br>'}</p>`;
    case 'HEADING': { const l = Math.min(6, Math.max(2, node.headingData?.level ?? 2)); return `<h${l}${style}>${inner()}</h${l}>`; }
    case 'BULLETED_LIST': return `<ul>${inner()}</ul>`;
    case 'ORDERED_LIST': return `<ol>${inner()}</ol>`;
    case 'LIST_ITEM': return `<li>${inner()}</li>`;
    case 'BLOCKQUOTE': return `<blockquote>${inner()}</blockquote>`;
    case 'DIVIDER': return '<hr>';
    case 'CODE_BLOCK': return `<pre>${inner()}</pre>`;
    case 'IMAGE': {
      const d = node.imageData ?? {};
      const size = d.image?.width && d.image?.height ? ` width="${Number(d.image.width)}" height="${Number(d.image.height)}"` : '';
      const pic = `<img src="${esc(media(d.image?.src))}" alt="${esc(d.altText)}"${size} loading="lazy">`;
      const linked = d.link?.url ? `<a href="${safeUrl(d.link.url)}">${pic}</a>` : pic;
      return `<figure>${linked}${d.caption ? `<figcaption>${esc(d.caption)}</figcaption>` : inner()}</figure>`;
    }
    case 'CAPTION': return `<figcaption>${inner()}</figcaption>`;
    case 'GALLERY': return `<div class="gallery">${((node.galleryData?.items ?? []) as Raw[]).map((i) => `<img src="${esc(media(i.image?.media?.src, 800))}" alt="${esc(i.altText)}" loading="lazy">`).join('')}</div>`;
    case 'VIDEO': {
      const src = node.videoData?.video?.src ?? {};
      if (src.url && !src.url.includes('wixstatic')) return embed(src.url);
      const file = src.url ?? `https://video.wixstatic.com/${src.id}`;
      return `<video controls preload="none" poster="${esc(media(node.videoData?.thumbnail?.src))}" src="${esc(file)}"></video>`;
    }
    case 'GIF': {
      const g = node.gifData?.original ?? {};
      return `<figure><img src="${safeUrl(g.gif ?? node.gifData?.downsized?.gif)}" alt="" loading="lazy"></figure>`;
    }
    case 'BUTTON': {
      const b = node.buttonData ?? {};
      return `<p style="text-align:center"><a class="btn navy" href="${safeUrl(b.link?.url)}">${esc(b.text)}</a></p>`;
    }
    case 'LINK_PREVIEW': { const u = node.linkPreviewData?.link?.url; return `<p><a href="${safeUrl(u)}">${esc(node.linkPreviewData?.title ?? u)}</a></p>`; }
    case 'EMBED': return embed(node.embedData?.src ?? '');
    default: return inner();
  }
}

export const richText = (content: Raw | undefined) => ((content?.nodes ?? []) as Raw[]).map(render).join('\n');

/** The plain words only, for labels. */
export const plainText = (content: Raw | string | undefined): string => {
  if (!content || typeof content === 'string') return content ?? '';
  const walk = (n: Raw): string => (n.textData?.text ?? '') + ((n.nodes ?? []) as Raw[]).map(walk).join('');
  return ((content.nodes ?? []) as Raw[]).map(walk).join(' ').trim();
};
