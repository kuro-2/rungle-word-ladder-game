export type Shared = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older phones, and pages opened over plain http
    const box = document.createElement('textarea');
    box.value = text;
    box.style.position = 'fixed';
    document.body.append(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}

/** The phone's own share sheet, or the clipboard when there is none. */
export async function share(text: string, url: string): Promise<Shared> {
  if (navigator.share) {
    try {
      await navigator.share({ text, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  return (await copy(`${text} ${url}`)) ? 'copied' : 'failed';
}
