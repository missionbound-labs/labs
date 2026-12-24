// @ts-check
import { lessons } from '../site/lessons.mjs';

const labels = {
  en: ['Explore', 'Try this', 'What to watch', 'Why it matters for Mission Bound'],
  ru: ['Подробнее', 'Что попробовать', 'На что смотреть', 'Как это связано с Mission Bound'],
  he: ['הסבר', 'מה לנסות', 'מה לבדוק', 'הקשר ל־Mission Bound']
};

/** @param {string} value */
function escape(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/** @param {keyof typeof lessons} path @param {string} page */
export function explain(path, page) {
  const anchor = path.startsWith('demos/') ? /<header class="lab-hero">[\s\S]*?<\/header>/ :
    path === 'chess/index.html' ? /<section class="heading">[\s\S]*?<\/section>/ :
    path === 'crema/transfer.html' ? /<h1[ >][\s\S]*?<\/p>/ : /<\/header>/;
  const native = page.match(/<html lang="(en|ru|he)"/)?.[1];
  if (!native || !anchor.test(page) || page.includes('id="mb-guide"')) throw Error('Check guide placement in '+path);
  const languages = /** @type {(keyof typeof labels)[]} */(Object.keys(labels));
  const variants = languages.map(lang => {
    const copy = lessons[path][lang];
    if (copy?.length !== 4 || copy.some(line=>!line.trim())) throw Error('Incomplete guide for '+path+' '+lang);
    const [title,...paragraphs] = copy.map(escape);
    const [toggle,...headings] = labels[lang];
    return `<details lang="${lang}" dir="${lang==='he'?'rtl':'ltr'}"${lang===native?'':' hidden'}>
      <summary><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>
        <span>${title}</span><b>${toggle}</b></summary>
      <div>${paragraphs.map((line,i)=>`<p><strong>${headings[i]}</strong>${line}</p>`).join('')}</div>
    </details>`;
  });
  const prefix = '../'.repeat(path.split('/').length-1);
  const guide = `<div id="mb-guide" class="${path.startsWith('air-traffic/')?'mb-night':''}">${variants.join('\n')}</div>`;
  return page.replace('</head>',`<link rel="stylesheet" href="${prefix}guide.css"></head>`)
    .replace(anchor,match=>match+'\n'+guide+`<script src="${prefix}guide.js"></script>`);
}
