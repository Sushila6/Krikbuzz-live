import { useState } from "react";

// Shows a recovery code once, with Copy and Download, and asks the person to confirm they saved it.
export default function RecoveryCodeBox({ code, onDone, doneLabel = "Continue" }: { code: string; onDone: () => void; doneLabel?: string }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the code is on screen, they can select it */
    }
  }
  function download() {
    const blob = new Blob([`Krikbuzz Live recovery code\n\n${code}\n\nKeep this somewhere safe. It works once.\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "krikbuzz-recovery-code.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <p className="np-warn" role="note">
        Save this code now. We cannot show it again. If you forget your password, this code is how you get back in.
      </p>
      <p className="recovery-code" aria-label="Your recovery code" tabIndex={0}>{code}</p>
      <div className="row">
        <button type="button" className="btn ghost" onClick={() => void copy()}>
          {copied ? "Copied ✓" : "Copy"}
        </button>
        <button type="button" className="btn ghost" onClick={download}>
          Download
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved my recovery code
      </label>
      <button type="button" className="btn primary wide" disabled={!saved} onClick={onDone}>
        {doneLabel}
      </button>
    </div>
  );
}
