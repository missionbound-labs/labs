// @ts-check
/** @param {HTMLElement} root @param {string} url */
export async function setupPrompt(root, url) {
  root.innerHTML = '<button type="button" class="primary" disabled>Copy prompt</button> '+
    '<span role="status"></span><details><summary>Read the prompt</summary>'+
    '<textarea aria-label="Setup prompt" readonly rows="9"></textarea></details>';
  const button = root.querySelector('button');
  const field = root.querySelector('textarea');
  const status = root.querySelector('span');
  const details = root.querySelector('details');
  try {
    const response = await fetch(url);
    if (!response.ok) throw Error();
    const raw = await response.text();
    field.value = raw.replace(/^[\s\S]*?^---\s*$/m,'').trim();
    button.disabled = false;
  } catch {
    status.textContent = 'Could not load the prompt. Use the setup guide.';
    details.hidden = true;
    return;
  }
  bindCopy(button,field,status,details);
}

export function bindCopy(button,field,status,details) {
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      status.textContent = 'Copied. Paste it into your coding agent.';
    } catch {
      details.open = true;
      field.focus();
      field.select();
      status.textContent = 'Text selected. Press Ctrl+C or ⌘C to copy.';
    }
  };
}
