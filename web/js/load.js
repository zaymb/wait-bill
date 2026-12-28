// model/ holds the export trained on competition data. model-synth/ is a stand-in
// trained on invented rows, used only when the real one is missing.
export async function loadModel() {
  for (const [dir, synthetic] of [["model", false], ["model-synth", true]]) {
    const res = await fetch(`${dir}/model.json`).catch(() => null);
    if (res?.ok) return { model: await res.json(), synthetic };
  }
  throw new Error("no model.json found");
}

export function showNotice(text) {
  const notice = document.getElementById("notice");
  notice.hidden = false;
  notice.textContent = text;
}

export const SYNTHETIC_NOTICE =
  "Placeholder model trained on invented rows. Every number on this page is meaningless until the real model is in.";
