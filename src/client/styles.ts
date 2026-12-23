/** PDF Studio stylesheet. UI surfaces use DSH theme tokens; literal colors are limited to annotation data, on-paper selection chrome, and elevation shadows. */
export const STYLES = `
@font-face {
  font-family: "PDF Studio Sans";
  src: url("/pdf-studio-assets/fonts/NotoSans-Regular.ttf") format("truetype");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "PDF Studio Sans";
  src: url("/pdf-studio-assets/fonts/NotoSans-Bold.ttf") format("truetype");
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "PDF Studio Sans";
  src: url("/pdf-studio-assets/fonts/NotoSans-Italic.ttf") format("truetype");
  font-weight: 400;
  font-style: italic;
  font-display: swap;
}
@font-face {
  font-family: "PDF Studio Sans";
  src: url("/pdf-studio-assets/fonts/NotoSans-BoldItalic.ttf") format("truetype");
  font-weight: 700;
  font-style: italic;
  font-display: swap;
}
@font-face { font-family: "PDF Studio Serif"; src: url("/pdf-studio-assets/fonts/NotoSerif-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Serif"; src: url("/pdf-studio-assets/fonts/NotoSerif-Bold.ttf") format("truetype"); font-weight: 700; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Serif"; src: url("/pdf-studio-assets/fonts/NotoSerif-Italic.ttf") format("truetype"); font-weight: 400; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Serif"; src: url("/pdf-studio-assets/fonts/NotoSerif-BoldItalic.ttf") format("truetype"); font-weight: 700; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Classic"; src: url("/pdf-studio-assets/fonts/LiberationSerif-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Classic"; src: url("/pdf-studio-assets/fonts/LiberationSerif-Bold.ttf") format("truetype"); font-weight: 700; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Classic"; src: url("/pdf-studio-assets/fonts/LiberationSerif-Italic.ttf") format("truetype"); font-weight: 400; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Classic"; src: url("/pdf-studio-assets/fonts/LiberationSerif-BoldItalic.ttf") format("truetype"); font-weight: 700; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Mono"; src: url("/pdf-studio-assets/fonts/LiberationMono-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Mono"; src: url("/pdf-studio-assets/fonts/LiberationMono-Bold.ttf") format("truetype"); font-weight: 700; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Mono"; src: url("/pdf-studio-assets/fonts/LiberationMono-Italic.ttf") format("truetype"); font-weight: 400; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Mono"; src: url("/pdf-studio-assets/fonts/LiberationMono-BoldItalic.ttf") format("truetype"); font-weight: 700; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Condensed"; src: url("/pdf-studio-assets/fonts/LiberationSansNarrow-Regular.ttf") format("truetype"); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Condensed"; src: url("/pdf-studio-assets/fonts/LiberationSansNarrow-Bold.ttf") format("truetype"); font-weight: 700; font-style: normal; font-display: swap; }
@font-face { font-family: "PDF Studio Condensed"; src: url("/pdf-studio-assets/fonts/LiberationSansNarrow-Italic.ttf") format("truetype"); font-weight: 400; font-style: italic; font-display: swap; }
@font-face { font-family: "PDF Studio Condensed"; src: url("/pdf-studio-assets/fonts/LiberationSansNarrow-BoldItalic.ttf") format("truetype"); font-weight: 700; font-style: italic; font-display: swap; }

.pdfs-page {
  --pdfs-ease: cubic-bezier(0.2, 0.7, 0.2, 1);
  --pdfs-paper: #ffffff;
  --pdfs-paper-accent: #2563eb;
  --pdfs-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.18);
  --pdfs-shadow-md: 0 10px 28px rgba(0, 0, 0, 0.24);
  --pdfs-shadow-lg: 0 24px 70px rgba(0, 0, 0, 0.34);
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.pdfs-rightbar-embed { display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden; }
.pdfs-rightbar-embed > .pdfs-page { flex: 1 1 auto; height: auto; min-height: 0; }
.pdfs-page *, .pdfs-page *::before, .pdfs-page *::after { box-sizing: border-box; }
.pdfs-page :where(button, input, textarea, select) { font: inherit; }
.pdfs-page :where(button) { color: inherit; }
.pdfs-page button:focus-visible, .pdfs-page input:focus-visible, .pdfs-page textarea:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.pdfs-page .pdfs-title-input:focus-visible,
.pdfs-page .pdfs-search input:focus-visible,
.pdfs-page .pdfs-form-field input:focus-visible,
.pdfs-page .pdfs-text-editor:focus-visible,
.pdfs-page .pdfs-ann-hit:focus-visible { outline: none; }
.pdfs-page ::selection { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
.pdfs-visually-hidden {
  position: absolute !important;
  width: 1px; height: 1px;
  padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0);
  white-space: nowrap; border: 0;
}
.pdfs-muted { color: var(--dsw-alias-label-secondary); }
.pdfs-hint {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  line-height: 1.5;
}
.pdfs-hint + .pdfs-hint { margin-top: 6px; }
.pdfs-count-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

/* Shared buttons */
.pdfs-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms var(--pdfs-ease), border-color 140ms var(--pdfs-ease), color 140ms var(--pdfs-ease), box-shadow 140ms var(--pdfs-ease);
}
.pdfs-btn:disabled { opacity: 0.45; cursor: default; }
.pdfs-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.pdfs-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary)); }
.pdfs-btn-secondary { background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-primary); }
.pdfs-btn-secondary:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.pdfs-btn-ghost { color: var(--dsw-alias-label-secondary); }
.pdfs-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.pdfs-btn-danger { background: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-bg-base); }
.pdfs-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary)); }
.pdfs-btn-danger-soft {
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 22%, transparent);
}
.pdfs-btn-danger-soft:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 16%, transparent); }
.pdfs-btn-small { min-height: 28px; padding: 0 9px; border-radius: 7px; font-size: 12px; }
.pdfs-btn-large { min-height: 38px; padding: 0 17px; font-size: 14px; }
.pdfs-btn-full { width: 100%; }
.pdfs-icon-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: background-color 140ms var(--pdfs-ease), color 140ms var(--pdfs-ease), opacity 140ms var(--pdfs-ease);
}
.pdfs-icon-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.pdfs-icon-btn:disabled { opacity: 0.35; cursor: default; }
.pdfs-icon-btn.is-active { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.pdfs-icon-btn-bordered { border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); width: 30px; height: 30px; border-radius: 7px; }
.pdfs-icon-btn-danger:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }

/* Spinner, toast, dialog */
.pdfs-spinner {
  display: inline-block;
  flex: none;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: pdfs-spin 700ms linear infinite;
  opacity: 0.8;
}
.pdfs-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 2000;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: min(560px, calc(100vw - 32px));
  padding: 10px 10px 10px 14px;
  transform: translateX(-50%);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.45;
  box-shadow: var(--pdfs-shadow-lg);
  animation: pdfs-toast-in 180ms var(--pdfs-ease);
}
.pdfs-toast::before {
  content: "";
  width: 4px;
  align-self: stretch;
  border-radius: 4px;
  background: var(--dsw-alias-brand-primary);
}
.pdfs-toast-error::before { background: var(--dsw-alias-state-error-primary); }
.pdfs-toast-message { min-width: 0; }
.pdfs-toast-action {
  flex: none;
  padding: 3px 7px;
  border: 0;
  border-radius: 6px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  color: var(--dsw-alias-brand-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.pdfs-toast-close { width: 26px; height: 26px; }

.pdfs-dialog {
  width: min(620px, calc(100vw - 32px));
  max-width: calc(100vw - 32px);
  max-height: calc(100dvh - 48px);
  margin: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  overflow: visible;
}
.pdfs-dialog-small { width: min(430px, calc(100vw - 32px)); }
.pdfs-dialog::backdrop {
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent);
  backdrop-filter: blur(3px);
}
.pdfs-dialog-card {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 48px);
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: var(--pdfs-shadow-lg);
}
.pdfs-dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 18px 0 22px;
}
.pdfs-dialog-head h2 { margin: 0; font-size: 16px; line-height: 1.35; font-weight: 600; letter-spacing: -0.005em; }
.pdfs-dialog-body { padding: 12px 22px 18px; overflow-y: auto; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.55; }
.pdfs-dialog-body p { margin: 0; }
.pdfs-dialog-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 22px 18px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, var(--dsw-alias-bg-layer-1));
}
.pdfs-dialog-delete { margin-right: auto; }
.pdfs-dialog-spacer { flex: 1; }

/* Library */
.pdfs-library-page { container-type: inline-size; overflow: hidden; }
.pdfs-library-head {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 28px max(clamp(20px, 4vw, 48px), calc((100% - 1080px) / 2)) 20px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
html[data-platform='darwin'] .pdfs-library-head { padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px)); }
.pdfs-brand-block { display: flex; align-items: flex-start; gap: 13px; min-width: 0; }
.pdfs-brand-mark {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1));
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-brand-primary);
}
.pdfs-brand-copy { min-width: 0; }
.pdfs-brand-copy h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; letter-spacing: -0.01em; }
.pdfs-brand-copy p { margin: 3px 0 0; max-width: 640px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.5; }
.pdfs-library-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.pdfs-library-actions .pdfs-btn { min-height: 34px; }
.pdfs-local-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  white-space: nowrap;
}
.pdfs-local-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }
.pdfs-library-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 22px max(clamp(20px, 4vw, 48px), calc((100% - 1080px) / 2)) 48px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.pdfs-library-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.pdfs-library-tools-label { display: flex; align-items: center; gap: 8px; }
.pdfs-library-tools-label h2 { margin: 0; font-size: 13px; font-weight: 600; }
.pdfs-search {
  margin-left: auto;
  display: flex;
  flex: 0 1 300px;
  align-items: center;
  gap: 8px;
  min-width: 200px;
  max-width: 340px;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  transition: border-color 140ms var(--pdfs-ease), box-shadow 140ms var(--pdfs-ease);
}
.pdfs-search:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.pdfs-search input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: 0; background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; }
.pdfs-search input::placeholder { color: var(--dsw-alias-label-secondary); }
.pdfs-no-results { margin: 30px 0; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; }

.pdfs-card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
.pdfs-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
  transition: transform 180ms var(--pdfs-ease), box-shadow 180ms var(--pdfs-ease), border-color 180ms var(--pdfs-ease);
}
@media (hover: hover) {
  .pdfs-card:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); box-shadow: var(--pdfs-shadow-md); }
  .pdfs-card:hover .pdfs-card-sheet { transform: rotate(-1deg) translateY(-2px); }
  .pdfs-card:hover .pdfs-card-delete, .pdfs-card:focus-within .pdfs-card-delete { opacity: 1; }
}
.pdfs-card-open { display: flex; flex-direction: column; width: 100%; padding: 0; border: 0; background: transparent; text-align: left; cursor: pointer; }
.pdfs-card-open:disabled { cursor: default; }
.pdfs-card-cover {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 144px;
  overflow: hidden;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, var(--dsw-alias-bg-layer-2)), var(--dsw-alias-bg-layer-2) 68%);
}
.pdfs-card[data-accent='1'] .pdfs-card-cover { background: linear-gradient(145deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-2) 70%); }
.pdfs-card[data-accent='2'] .pdfs-card-cover { background: linear-gradient(120deg, var(--dsw-alias-bg-layer-2), color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, var(--dsw-alias-bg-layer-1))); }
.pdfs-card[data-accent='3'] .pdfs-card-cover { background: linear-gradient(160deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-2)), var(--dsw-alias-bg-layer-1)); }
.pdfs-card-sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 84px;
  height: 108px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 4px 7px 7px 4px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-brand-primary);
  transform: rotate(-3deg);
  box-shadow: var(--pdfs-shadow-sm);
  transition: transform 180ms var(--pdfs-ease);
}
.pdfs-card-fold {
  position: absolute;
  top: 0;
  right: 0;
  width: 18px;
  height: 18px;
  border-radius: 0 6px 0 7px;
  background: linear-gradient(225deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, var(--dsw-alias-border-l1)) 49%, transparent 51%);
}
.pdfs-card-lines { display: flex; flex-direction: column; gap: 4px; width: 48px; }
.pdfs-card-lines i { display: block; height: 3px; border-radius: 3px; background: var(--dsw-alias-border-l2); }
.pdfs-card-lines i:nth-child(1) { width: 40px; }
.pdfs-card-lines i:nth-child(2) { width: 48px; }
.pdfs-card-lines i:nth-child(3) { width: 44px; }
.pdfs-card-lines i:nth-child(4) { width: 28px; }
.pdfs-card-pages {
  position: absolute;
  top: 10px;
  right: 10px;
  padding: 3px 8px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 85%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 80%, transparent);
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  line-height: 1.2;
  backdrop-filter: blur(4px);
}
.pdfs-card-info { display: flex; flex-direction: column; gap: 5px; min-width: 0; padding: 12px 14px 14px; }
.pdfs-card-name {
  display: -webkit-box;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 550;
  line-height: 1.35;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.pdfs-card-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.pdfs-meta-dot { width: 3px; height: 3px; border-radius: 50%; background: var(--dsw-alias-border-l2); }
.pdfs-card-date { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.pdfs-card-delete {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  width: 28px;
  height: 28px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 85%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 80%, transparent);
  opacity: 0.72;
  backdrop-filter: blur(6px);
  transition: opacity 140ms var(--pdfs-ease), background-color 140ms var(--pdfs-ease), color 140ms var(--pdfs-ease);
}
.pdfs-card-delete:hover:not(:disabled) { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-state-error-primary); }
.pdfs-card-busy {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent);
  backdrop-filter: blur(2px);
  color: var(--dsw-alias-brand-primary);
}
.pdfs-card-skeleton { pointer-events: none; }
.pdfs-skeleton {
  border-radius: 8px;
  background: linear-gradient(90deg, var(--dsw-alias-bg-layer-2) 25%, color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-2)) 37%, var(--dsw-alias-bg-layer-2) 63%);
  background-size: 400% 100%;
  animation: pdfs-shimmer 1.5s ease infinite;
}
.pdfs-skeleton-cover { width: 100%; height: 144px; border-radius: 0; }
.pdfs-skeleton-body { display: flex; flex-direction: column; gap: 9px; padding: 14px; }
.pdfs-skeleton-line { width: 76%; height: 12px; }
.pdfs-skeleton-line-short { width: 46%; height: 10px; }

.pdfs-state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  max-width: 520px;
  margin: 42px auto;
  padding: 28px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}
.pdfs-state-card h2 { margin: 0; color: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 600; }
.pdfs-state-card p { margin: 0; font-size: 13px; }
.pdfs-empty { display: flex; flex-direction: column; align-items: center; gap: 13px; max-width: 660px; margin: clamp(8px, 4vh, 46px) auto 0; padding: 8px 12px 30px; text-align: center; }
.pdfs-empty-art { width: min(290px, 74%); height: auto; }
.pdfs-empty-copy h2 { margin: 0 0 7px; font-size: 23px; font-weight: 600; line-height: 1.25; letter-spacing: -0.012em; }
.pdfs-empty-copy p { max-width: 500px; margin: 0 auto; color: var(--dsw-alias-label-secondary); font-size: 13.5px; line-height: 1.6; }
.pdfs-empty-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; }
.pdfs-empty-drop {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 7px;
  max-width: 100%;
  margin-top: 4px;
  padding: 9px 15px;
  border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 55%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
.pdfs-drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent);
  backdrop-filter: blur(4px);
  pointer-events: none;
}
.pdfs-drop-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 30px 40px;
  border: 2px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent);
  border-radius: 20px;
  background: var(--dsw-alias-bg-overlay);
  text-align: center;
  box-shadow: var(--pdfs-shadow-lg);
}
.pdfs-drop-icon {
  display: grid;
  place-items: center;
  width: 58px;
  height: 58px;
  margin-bottom: 2px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  color: var(--dsw-alias-brand-primary);
}
.pdfs-drop-card strong { font-size: 18px; font-weight: 600; }
.pdfs-drop-card span { color: var(--dsw-alias-label-secondary); font-size: 13px; }
.pdfs-drop-card small { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }

@container (max-width: 720px) {
  .pdfs-library-head { flex-direction: column; align-items: stretch; gap: 14px; padding-bottom: 16px; }
  .pdfs-library-actions { justify-content: flex-start; }
  .pdfs-library-head .pdfs-local-badge { display: none; }
  .pdfs-library-body { padding-top: 16px; gap: 14px; }
  .pdfs-card-grid { grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 12px; }
  .pdfs-card-cover, .pdfs-skeleton-cover { min-height: 122px; height: 122px; }
  .pdfs-card-sheet { width: 72px; height: 94px; }
  .pdfs-card-info { padding: 10px 12px 12px; }
  .pdfs-library-tools-label { flex-basis: 100%; }
  .pdfs-search { order: 2; flex-basis: 100%; max-width: none; margin-left: 0; min-width: 0; }
  .pdfs-empty-copy h2 { font-size: 20px; }
  .pdfs-empty { margin-top: 12px; }
}

/* Editor shell */
.pdfs-editor-page { background: var(--dsw-alias-bg-base); }
.pdfs-editor-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 0 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
html[data-platform='darwin'] .pdfs-editor-head { padding-top: var(--dsh-frame-top-clearance, 0px); height: auto; }
.pdfs-editor-head-start { display: flex; flex: 1 1 auto; align-items: center; gap: 7px; min-width: 0; }
.pdfs-editor-head-end { display: flex; flex: none; align-items: center; gap: 3px; margin-left: auto; }
.pdfs-editor-mark { display: inline-flex; flex: none; align-items: center; justify-content: center; color: var(--dsw-alias-brand-primary); }
.pdfs-gate-title { font-size: 14px; font-weight: 550; }
.pdfs-title-input {
  flex: 0 1 300px;
  min-width: 54px;
  height: 32px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  outline: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 550;
  text-overflow: ellipsis;
  transition: background-color 140ms var(--pdfs-ease), border-color 140ms var(--pdfs-ease);
}
.pdfs-title-input:hover { background: var(--dsw-alias-bg-layer-1); }
.pdfs-title-input:focus { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.pdfs-save-status {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
}
button.pdfs-save-status { cursor: pointer; }
button.pdfs-save-status.is-error:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.pdfs-save-status.is-error { color: var(--dsw-alias-state-error-primary); }
.pdfs-head-divider { width: 1px; height: 20px; margin: 0 4px; background: var(--dsw-alias-border-l1); flex: none; }
.pdfs-head-details { height: 32px; padding: 0 9px; color: var(--dsw-alias-label-secondary); }
.pdfs-head-details:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.pdfs-head-export { height: 32px; }
.pdfs-conflict-bar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, var(--dsw-alias-bg-layer-1));
  font-size: 12.5px;
}
.pdfs-conflict-copy { display: flex; flex: 1 1 360px; flex-direction: column; gap: 2px; min-width: 0; color: var(--dsw-alias-label-secondary); line-height: 1.45; }
.pdfs-conflict-copy strong { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600; }
.pdfs-conflict-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.pdfs-error-bar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, var(--dsw-alias-bg-layer-1));
  font-size: 12.5px;
}

.pdfs-editor-body { position: relative; display: flex; flex: 1; min-width: 0; min-height: 0; overflow: hidden; }
.pdfs-scrim { position: absolute; inset: 0; z-index: 30; border: 0; background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); backdrop-filter: blur(1px); cursor: pointer; }
.pdfs-sidebar { display: flex; flex: none; flex-direction: column; min-width: 0; min-height: 0; background: var(--dsw-alias-bg-base); }
.pdfs-pages-sidebar { width: 208px; border-right: 1px solid var(--dsw-alias-border-l1); }
.pdfs-inspector-sidebar { width: 264px; border-left: 1px solid var(--dsw-alias-border-l1); }
.pdfs-sidebar-overlay {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 40;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: var(--pdfs-shadow-md);
}
.pdfs-sidebar-left { left: 0; width: 236px; max-width: 86%; border-right: 1px solid var(--dsw-alias-border-l1); }
.pdfs-sidebar-right { right: 0; width: min(292px, 88%); border-left: 1px solid var(--dsw-alias-border-l1); }
.pdfs-sidebar-head { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 8px; min-height: 46px; padding: 11px 9px 8px 14px; }
.pdfs-sidebar-title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pdfs-sidebar-title h2 { margin: 0; font-size: 13px; font-weight: 600; line-height: 1.3; letter-spacing: 0.005em; }
.pdfs-sidebar-empty { margin: 0; padding: 14px 16px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.5; }

.pdfs-pages-actions { display: flex; flex: none; flex-direction: column; gap: 6px; padding: 0 11px 10px; }
.pdfs-pages-actions .pdfs-btn { width: 100%; justify-content: flex-start; }
.pdfs-thumb-list { display: flex; flex: 1; flex-direction: column; align-items: center; gap: 9px; min-height: 0; margin: 0; padding: 3px 9px 22px; overflow-y: auto; list-style: none; }
.pdfs-thumb-item {
  position: relative;
  display: flex;
  flex: none;
  justify-content: center;
  width: 100%;
  padding: 4px 0 8px;
  border-radius: 9px;
  cursor: grab;
  transition: background-color 140ms var(--pdfs-ease), opacity 140ms var(--pdfs-ease);
}
.pdfs-thumb-item:active { cursor: grabbing; }
.pdfs-thumb-item.is-dragging { opacity: 0.45; }
.pdfs-thumb-item.is-selected { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
.pdfs-thumb-item.pdfs-drop-before::before, .pdfs-thumb-item.pdfs-drop-after::after {
  content: "";
  position: absolute;
  left: 6px;
  right: 6px;
  z-index: 2;
  height: 2px;
  border-radius: 2px;
  background: var(--dsw-alias-brand-primary);
}
.pdfs-thumb-item.pdfs-drop-before::before { top: -5px; }
.pdfs-thumb-item.pdfs-drop-after::after { bottom: -2px; }
.pdfs-thumb { display: flex; flex-direction: column; align-items: center; gap: 5px; width: 100%; padding: 0; border: 0; border-radius: 8px; background: transparent; cursor: pointer; }
.pdfs-thumb-frame {
  display: flex;
  justify-content: center;
  width: 100%;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  transition: border-color 140ms var(--pdfs-ease), box-shadow 140ms var(--pdfs-ease);
}
.pdfs-thumb:hover .pdfs-thumb-frame { border-color: var(--dsw-alias-border-l2); }
.pdfs-thumb-item.is-selected .pdfs-thumb-frame { border-color: var(--pdfs-paper-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--pdfs-paper-accent) 22%, transparent); }
.pdfs-thumb-render {
  position: relative;
  display: block;
  width: 128px;
  max-width: 100%;
  overflow: hidden;
  border-radius: 2px;
  background: var(--pdfs-paper);
  box-shadow: var(--pdfs-shadow-sm);
}
.pdfs-thumb-render canvas { display: block; width: 100% !important; height: 100% !important; }
.pdfs-thumb-skeleton {
  position: absolute;
  inset: 0;
  background: var(--dsw-alias-bg-layer-2);
  animation: pdfs-pulse 1.4s ease-in-out infinite;
}
.pdfs-thumb-error { position: absolute; inset: 0; display: grid; place-items: center; color: var(--dsw-alias-state-error-primary); font-weight: 700; }
.pdfs-thumb-num { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1; font-variant-numeric: tabular-nums; }
.pdfs-thumb-item.is-selected .pdfs-thumb-num { color: var(--dsw-alias-label-primary); font-weight: 600; }

/* Workbench */
.pdfs-workbench { position: relative; display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; background: var(--dsw-alias-bg-base); }
.pdfs-tool-strip {
  display: flex;
  flex: none;
  align-items: center;
  gap: 3px;
  min-height: 48px;
  padding: 8px 10px;
  overflow-x: auto;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  scrollbar-width: none;
}
.pdfs-tool-strip::-webkit-scrollbar { display: none; }
.pdfs-tool-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms var(--pdfs-ease), color 140ms var(--pdfs-ease), border-color 140ms var(--pdfs-ease);
}
.pdfs-tool-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.pdfs-tool-btn.is-active {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  color: var(--dsw-alias-brand-primary);
}
.pdfs-tool-btn:disabled { opacity: 0.4; cursor: default; }
.pdfs-viewer {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background-color: var(--dsw-alias-bg-base);
  background-image: radial-gradient(color-mix(in srgb, var(--dsw-alias-border-l1) 58%, transparent) 1px, transparent 1.15px);
  background-size: 18px 18px;
  background-position: -1px -1px;
}
.pdfs-viewer-empty, .pdfs-viewer-message {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 26px;
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}
.pdfs-viewer-empty h2, .pdfs-viewer-message h2 { margin: 0; color: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 600; }
.pdfs-viewer-empty p, .pdfs-viewer-message p { max-width: 430px; margin: 0; font-size: 13px; line-height: 1.55; }
.pdfs-empty-page-icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  margin-bottom: 2px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, var(--dsw-alias-border-l1));
  border-radius: 15px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-brand-primary);
}
.pdfs-canvas-scroll { position: absolute; inset: 0; overflow: auto; }
.pdfs-canvas-pad {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: max-content;
  min-height: 100%;
  padding: 26px 24px 96px;
}
.pdfs-page-surface {
  position: relative;
  flex: none;
  background: var(--pdfs-paper);
  box-shadow: var(--pdfs-shadow-md);
}
.pdfs-canvas { display: block; }
.pdfs-page-loading, .pdfs-page-error {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  text-align: center;
  backdrop-filter: blur(1px);
}
.pdfs-page-error p { margin: 0; }
.pdfs-tool-hint {
  position: absolute;
  top: 10px;
  left: 50%;
  z-index: 7;
  max-width: calc(100% - 24px);
  padding: 5px 11px;
  overflow: hidden;
  transform: translateX(-50%);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 92%, transparent);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
  box-shadow: var(--pdfs-shadow-sm);
  pointer-events: none;
  backdrop-filter: blur(6px);
}
.pdfs-text-runs { position: absolute; inset: 0; z-index: 4; pointer-events: none; }
.pdfs-text-run {
  position: absolute;
  margin: 0;
  padding: 0;
  appearance: none;
  border: 0;
  border-radius: 1px;
  background: transparent;
  cursor: text;
  pointer-events: auto;
}
@media (hover: hover) {
  .pdfs-text-run:hover {
    background: color-mix(in srgb, var(--pdfs-paper-accent) 12%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pdfs-paper-accent) 48%, transparent);
  }
}
.pdfs-text-run:focus-visible {
  outline: 2px solid var(--pdfs-paper-accent);
  outline-offset: 1px;
  background: color-mix(in srgb, var(--pdfs-paper-accent) 12%, transparent);
}
.pdfs-text-runs-status {
  position: absolute;
  bottom: 18px;
  left: 50%;
  max-width: calc(100% - 24px);
  padding: 6px 11px;
  overflow: hidden;
  transform: translateX(-50%);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 92%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
  box-shadow: var(--pdfs-shadow-sm);
  pointer-events: none;
}
.pdfs-page-bar {
  position: absolute;
  bottom: 16px;
  left: 50%;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: calc(100% - 24px);
  padding: 5px 8px;
  overflow-x: auto;
  transform: translateX(-50%);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--pdfs-shadow-md);
  white-space: nowrap;
  backdrop-filter: blur(6px);
}
.pdfs-page-bar .pdfs-icon-btn { width: 30px; height: 30px; }
.pdfs-page-bar-label { padding: 0 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; }
.pdfs-zoom-label { min-width: 42px; padding: 0 2px; color: var(--dsw-alias-label-secondary); font-size: 12px; text-align: center; font-variant-numeric: tabular-nums; }
.pdfs-fit-btn { padding: 4px 7px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; cursor: pointer; }
.pdfs-fit-btn:hover { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.pdfs-minus-glyph { font-size: 18px; line-height: 1; font-weight: 500; }

/* Annotation layer */
.pdfs-ann-layer { position: absolute; inset: 0; z-index: 4; overflow: visible; user-select: none; -webkit-user-select: none; }
.pdfs-ann-layer.pdfs-tool-text { cursor: text; }
.pdfs-ann-layer.pdfs-tool-highlight, .pdfs-ann-layer.pdfs-tool-rect, .pdfs-ann-layer.pdfs-tool-ink { cursor: crosshair; }
.pdfs-ann-layer.pdfs-tool-image { cursor: copy; }
.pdfs-ann-layer.pdfs-ann-inert { pointer-events: none; }
.pdfs-ann { position: absolute; display: block; box-sizing: border-box; pointer-events: none; }
.pdfs-ann-text {
  height: auto;
  margin: 0;
  padding: 0;
  font-family: "PDF Studio Sans", "Noto Sans", sans-serif;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-break: normal;
  text-rendering: geometricPrecision;
}
.pdfs-ann-highlight { border-radius: 1px; }
.pdfs-ann-rect { border-radius: 0; }
.pdfs-ann-ink { inset: 0; width: 100%; height: 100%; overflow: visible; }
.pdfs-ann-image { object-fit: fill; }
.pdfs-draft-shape { position: absolute; z-index: 3; display: block; box-sizing: border-box; pointer-events: none; }
.pdfs-draft-ink { position: absolute; inset: 0; z-index: 3; display: block; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.pdfs-ann-hit {
  position: absolute;
  z-index: 2;
  border-radius: 2px;
  outline: 0;
  cursor: move;
  touch-action: none;
}
@media (hover: hover) {
  .pdfs-ann-hit:hover { box-shadow: 0 0 0 1px color-mix(in srgb, var(--pdfs-paper-accent) 55%, transparent); }
}
.pdfs-ann-hit:focus-visible { box-shadow: 0 0 0 2px var(--pdfs-paper-accent); }
.pdfs-selection {
  position: absolute;
  z-index: 5;
  border: 1.5px solid var(--pdfs-paper-accent);
  border-radius: 2px;
  pointer-events: none;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--pdfs-paper) 75%, transparent);
}
.pdfs-handle {
  position: absolute;
  width: 10px;
  height: 10px;
  transform: translate(-50%, -50%);
  border: 1.5px solid var(--pdfs-paper-accent);
  border-radius: 3px;
  background: var(--pdfs-paper);
  pointer-events: auto;
  touch-action: none;
  box-shadow: var(--pdfs-shadow-sm);
}
.pdfs-handle::after { content: ""; position: absolute; inset: -6px; }
.pdfs-text-editor {
  position: absolute;
  z-index: 9;
  margin: 0;
  padding: 0;
  overflow: hidden;
  resize: none;
  border: 1.5px solid var(--pdfs-paper-accent);
  border-radius: 2px;
  outline: 0;
  background: color-mix(in srgb, var(--pdfs-paper) 86%, transparent);
  font-family: "PDF Studio Sans", "Noto Sans", sans-serif;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--pdfs-paper-accent) 18%, transparent);
  caret-color: currentColor;
  text-rendering: geometricPrecision;
}
.pdfs-text-editor::placeholder { color: rgba(15, 23, 42, 0.52); opacity: 1; }

/* Inspector */
.pdfs-inspector-scroll { display: flex; flex: 1; flex-direction: column; gap: 12px; min-height: 0; padding: 0 12px 24px; overflow-y: auto; }
.pdfs-panel-section { flex: none; padding: 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-base); }
.pdfs-panel-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.pdfs-panel-heading h3 { margin: 0; font-size: 12px; font-weight: 600; line-height: 1.35; }
.pdfs-panel-meta { color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; }
.pdfs-page-size { margin: 0 0 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; }
.pdfs-page-actions { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; margin-bottom: 10px; }
.pdfs-page-actions .pdfs-icon-btn { justify-self: center; }
.pdfs-controls { display: flex; flex-direction: column; gap: 10px; }
.pdfs-panel-section > .pdfs-btn { margin-top: 10px; }
.pdfs-panel-section > .pdfs-hint + .pdfs-btn { margin-top: 10px; }
.pdfs-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.pdfs-field-label { color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 500; line-height: 1.35; }
.pdfs-field-control { display: flex; align-items: center; min-width: 0; }
.pdfs-color-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pdfs-swatches { display: flex; flex-wrap: wrap; gap: 6px; }
.pdfs-swatch {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent);
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent);
  cursor: pointer;
  transition: transform 120ms var(--pdfs-ease), box-shadow 120ms var(--pdfs-ease);
}
.pdfs-swatch:hover { transform: scale(1.08); }
.pdfs-swatch.is-active { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.pdfs-color-custom {
  position: relative;
  display: inline-flex;
  padding: 0;
  width: 26px;
  height: 26px;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
  cursor: pointer;
}
.pdfs-color-custom input {
  position: absolute;
  inset: -5px;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.pdfs-color-custom.is-active,
.pdfs-color-custom:focus-visible {
  outline: 2px solid var(--pdfs-paper-accent);
  outline-offset: 2px;
}
.pdfs-color-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  margin-top: 8px;
  padding: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
}
.pdfs-color-picker-head { display: flex; align-items: center; gap: 8px; }
.pdfs-color-preview {
  flex: none;
  width: 24px;
  height: 24px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
}
.pdfs-color-hex { flex: 1; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.pdfs-color-slider {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr) 34px;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.2;
}
.pdfs-color-slider input { width: 100%; min-width: 0; margin: 0; accent-color: var(--dsw-alias-brand-primary); }
.pdfs-color-slider output { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; text-align: right; }
.pdfs-range-row { display: flex; align-items: center; gap: 9px; width: 100%; }
.pdfs-range-row input[type='range'] { flex: 1; min-width: 0; height: 20px; margin: 0; accent-color: var(--dsw-alias-brand-primary); cursor: pointer; }
.pdfs-range-value { flex: none; min-width: 42px; color: var(--dsw-alias-label-secondary); font-size: 11px; text-align: right; font-variant-numeric: tabular-nums; }
.pdfs-segmented { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.pdfs-segment { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 26px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.pdfs-segment:hover { color: var(--dsw-alias-label-primary); }
.pdfs-segment.is-active { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: var(--pdfs-shadow-sm); }
.pdfs-toggle-row { display: flex; gap: 6px; }
.pdfs-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  cursor: pointer;
}
.pdfs-toggle:hover { color: var(--dsw-alias-label-primary); }
.pdfs-toggle-strong { font-weight: 700; }
.pdfs-toggle-italic { font-family: Georgia, "Times New Roman", serif; font-style: italic; }
.pdfs-toggle.is-active {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
}
.pdfs-check { display: flex; align-items: center; gap: 8px; color: var(--dsw-alias-label-primary); font-size: 12.5px; cursor: pointer; user-select: none; }
.pdfs-check input { margin: 0; accent-color: var(--dsw-alias-brand-primary); }
.pdfs-inspector-delete { margin-top: 10px; }

/* Details dialog forms */
.pdfs-form { display: flex; flex-direction: column; gap: 12px; }
.pdfs-form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.pdfs-form-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 500; }
.pdfs-form-field input {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  outline: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 400;
  transition: border-color 140ms var(--pdfs-ease), box-shadow 140ms var(--pdfs-ease);
}
.pdfs-form-field input:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.pdfs-form-field input[aria-invalid='true'] { border-color: var(--dsw-alias-state-error-primary); }
.pdfs-form-field input::placeholder { color: var(--dsw-alias-label-secondary); }
.pdfs-form-error { color: var(--dsw-alias-state-error-primary); font-size: 11.5px; font-weight: 400; }
.pdfs-details-sources { margin-top: 18px; padding-top: 15px; border-top: 1px solid var(--dsw-alias-border-l1); }
.pdfs-details-sources h3 { margin: 0 0 8px; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; }
.pdfs-details-sources ul { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
.pdfs-details-sources li { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); font-size: 12px; }
.pdfs-source-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 7px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); color: var(--dsw-alias-brand-primary); }
.pdfs-source-name { flex: 1; min-width: 0; overflow: hidden; color: var(--dsw-alias-label-primary); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.pdfs-source-kind { flex: none; color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; }
.pdfs-source-size { flex: none; min-width: 48px; color: var(--dsw-alias-label-secondary); font-size: 11px; text-align: right; font-variant-numeric: tabular-nums; }

/* Project loading gate */
.pdfs-gate-body { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 9px; padding: 28px; color: var(--dsw-alias-label-secondary); text-align: center; }
.pdfs-gate-body h2 { margin: 0; color: var(--dsw-alias-label-primary); font-size: 17px; font-weight: 600; }
.pdfs-gate-body p { max-width: 420px; margin: 0; font-size: 13px; line-height: 1.55; }
.pdfs-gate-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 5px; }

/* OCR, form, and search side panels */
.pdfs-panel-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 4px; }
.pdfs-panel-error { margin: 8px 0 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 1.45; }
.pdfs-select, .pdfs-text-input {
  width: 100%;
  height: 32px;
  padding: 0 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  outline: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
}
.pdfs-textarea {
  width: 100%;
  min-height: 66px;
  padding: 7px 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  outline: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  line-height: 1.45;
  resize: vertical;
}
.pdfs-select:focus, .pdfs-text-input:focus, .pdfs-textarea:focus {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
}
.pdfs-select:disabled, .pdfs-text-input:disabled, .pdfs-textarea:disabled { opacity: 0.6; }
.pdfs-list { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
.pdfs-list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
}
.pdfs-list-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 12px; }
.pdfs-list-copy strong { font-weight: 500; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.pdfs-list-copy span { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.pdfs-form-item { display: flex; flex-direction: column; gap: 5px; padding: 9px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.pdfs-form-item:last-child { border-bottom: 0; }
.pdfs-form-item-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.pdfs-form-label { color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
.pdfs-badge {
  display: inline-flex;
  align-items: center;
  min-height: 17px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  font-weight: 500;
  white-space: nowrap;
}
.pdfs-form-group-head {
  align-self: flex-start;
  min-height: 24px;
  margin: 0 0 2px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.pdfs-form-group-head.is-active {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
}
.pdfs-search-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 8px 0 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-secondary);
}
.pdfs-search-input-row:focus-within {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
}
.pdfs-search-input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; color: var(--dsw-alias-label-primary); font-size: 12.5px; }
.pdfs-search-input::-webkit-search-cancel-button { display: none; }
.pdfs-search-result {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 8px 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  text-align: left;
  cursor: pointer;
}
.pdfs-search-result:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.pdfs-search-page { color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
.pdfs-search-snippet { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 12px; line-height: 1.45; }
.pdfs-search-overlay { position: absolute; inset: 0; z-index: 6; pointer-events: none; }
.pdfs-search-hit {
  position: absolute;
  border-radius: 2px;
  background: color-mix(in srgb, #f5b942 46%, transparent);
  box-shadow: 0 0 0 1px #d97706;
  mix-blend-mode: multiply;
}
.pdfs-head-redact { gap: 5px; }
.pdfs-head-redact-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 18%, transparent);
  font-size: 10px;
  font-weight: 700;
}

@keyframes pdfs-spin { to { transform: rotate(360deg); } }
@keyframes pdfs-shimmer { 0% { background-position: 100% 0; } 100% { background-position: 0 0; } }
@keyframes pdfs-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
@keyframes pdfs-toast-in { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }

@media (max-width: 600px) {
  .pdfs-form-row { grid-template-columns: 1fr; }
  .pdfs-dialog-head { padding: 16px 14px 0 18px; }
  .pdfs-dialog-body { padding: 10px 18px 16px; }
  .pdfs-dialog-foot { padding: 12px 18px 16px; }
  .pdfs-head-details { display: none; }
  .pdfs-editor-head { padding-inline: 8px; gap: 4px; }
  .pdfs-editor-head-end { gap: 1px; }
  .pdfs-head-divider { margin: 0 2px; }
  .pdfs-sidebar { --pdfs-narrow: 1; }
  .pdfs-pages-sidebar { width: 236px; }
  .pdfs-inspector-sidebar { width: min(292px, 92%); }
}
.pdfs-editor-page[data-tiny='true'] .pdfs-editor-head { flex-wrap: wrap; padding: 6px 8px; row-gap: 2px; }
.pdfs-editor-page[data-tiny='true'] .pdfs-editor-head-start { flex-basis: 100%; }
.pdfs-editor-page[data-tiny='true'] .pdfs-editor-head-end { flex-wrap: wrap; justify-content: flex-start; width: 100%; margin-left: 0; }
.pdfs-editor-page[data-tiny='true'] .pdfs-editor-mark { display: none; }
.pdfs-editor-page[data-tiny='true'] .pdfs-head-details { display: none; }
@media (hover: none) {
  .pdfs-card-delete { opacity: 0.85; }
}
@media (prefers-reduced-motion: reduce) {
  .pdfs-page *, .pdfs-page *::before, .pdfs-page *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
  .pdfs-spinner { animation-duration: 1.2s !important; animation-iteration-count: infinite !important; }
}
`
