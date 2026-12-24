// @ts-check
// Static demos keep their own UI language. Crema also allows changing it during a run.
(() => {
  const guide = document.getElementById('mb-guide');
  if (!guide) return;
  const variants = Array.from(guide.querySelectorAll('details'));
  const root = document.documentElement;
  function show(lang) {
    const selected = variants.find(item=>item.lang===lang) || variants.find(item=>item.lang===root.lang);
    if (!selected || !selected.hidden) return;
    const previous = variants.find(item=>!item.hidden);
    selected.open = previous?.open || false;
    for (const item of variants) item.hidden = item !== selected;
  }
  // A saved gallery preference must not override the language of an English-only demo.
  const lang = new URLSearchParams(location.search).get('lang');
  show(lang || root.lang);
  new MutationObserver(()=>show(root.lang)).observe(root,{attributes:true,attributeFilter:['lang']});
})();
