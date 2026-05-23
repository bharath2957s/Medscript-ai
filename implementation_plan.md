# Manual Paint Redaction Tool — Implementation Plan

## Overview

The automatic OCR+regex masking in `imageMasking.ts` can miss handwritten names and phone numbers. We need to add a **manual paint/brush redaction tool** that lets the user black-out any region on the uploaded image themselves — before it is sent to Gemini.

The tool lives **inside the existing "Enhance Image" editor section**, styled to match the existing UI exactly.

---

## Architecture Summary

```
Original Image (kept internally)
     ↓
User clicks "Redact" button in ImageEditor toolbar
     ↓
ManualRedactionModal opens (full-screen canvas overlay)
     ↓
User paints black strokes (freehand or rect) over sensitive areas
     ↓
"Save Mask" → canvas exports redacted DataURL
     ↓
Masked preview shown in existing UI (replaces maskedImage state)
     ↓
ONLY masked image is sent to Gemini (existing sendToGemini() path)
```

The masked image from manual paint **replaces** (or augments) the existing `maskedImage` state, so all downstream logic (send-to-Gemini, privacy badge, etc.) continues working unchanged.

---

## Proposed Changes

### Component: `ManualRedactionModal` — [NEW] inside `App.tsx`

A self-contained React component that:
- Receives `imageDataUrl` and `onSave(redactedDataUrl)` / `onClose()` callbacks
- Renders as a fixed full-screen modal (zIndex 150, above everything)
- Contains:
  - A `<canvas>` that renders the image + live brush strokes
  - **Toolbar** (consistent styling with existing `toolBtnStyle`):
    - Brush size: Small (8px) / Medium (20px) / Large (40px)
    - Undo button
    - Clear Mask button
    - Save Mask button (green, full-width)
    - Close / Cancel button
  - Mouse + touch event handlers for freehand black painting
  - Keyboard shortcut: `Escape` = close

**Key implementation details:**
- Canvas is initialized with the image drawn first
- Brush strokes are drawn as solid black fills in `onMouseMove` / `onTouchMove`
- Undo: maintain a stack of canvas `ImageData` snapshots (up to 20 steps)
- "Clear Mask" redraws the original image over the canvas
- "Save Mask" calls `canvas.toDataURL('image/jpeg', 0.92)` and passes to `onSave`

---

### MODIFY: `ImageEditor` component (lines 490–693 of App.tsx)

#### Add "Redact" button to the toolbar row (lines 620–626)

Add a 4th button to the existing array:
```tsx
{ label: 'Redact', icon: PenLine, action: () => setRedactMode(true), active: false }
```

#### Add local state and rendering

```tsx
const [redactMode, setRedactMode] = useState(false);
// ... (inside return JSX, alongside cropMode):
{redactMode && (
  <ManualRedactionModal
    imageDataUrl={displayImage}
    onSave={(redactedUrl) => { onDisplayChange(redactedUrl); setRedactMode(false); }}
    onClose={() => setRedactMode(false)}
  />
)}
```

#### Add Lucide icon import

`PenLine` from `lucide-react` (already imported; if not present, add it).

---

### MODIFY: `App.tsx` — `runMasking` / `sendToGemini` flow

**No changes needed.** The manual redaction replaces `displayImage` via `onDisplayChange`, then when the user clicks "Run AI Validation", `runMasking()` runs on the already-painted image. The pipeline is:

1. User paints → `onDisplayChange(paintedUrl)` updates `displayImage`
2. User clicks "Run AI Validation" → `runMasking()` uses `displayImage` (the painted one)
3. OCR+auto-masking runs on top of manual mask → `maskedImage` set
4. "Send to Gemini" sends `maskedImage` (never original)

> This means manual mask + auto-OCR mask are **combined** naturally, giving best-of-both coverage.

---

### MODIFY: `App.tsx` — icon imports (line 5–9)

Add `PenLine` to the existing `lucide-react` import if not present.

---

## Open Questions

> [!IMPORTANT]
> **Should manual redaction REPLACE the auto-OCR step, or be combined with it?**
> Currently, the plan combines them (manual paint first → auto-OCR runs on already-painted image). This gives maximum coverage. If you want manual-only mode (skip OCR entirely after painting), please let me know.

> [!NOTE]
> The "Run AI Validation" button already runs auto-OCR masking. After manual painting, the OCR still runs on the painted image. If the painted regions were large black blocks, OCR won't re-detect them. This is safe.

---

## Files Changed

| File | Change |
|------|--------|
| `src/App.tsx` | [NEW] `ManualRedactionModal` component; [MODIFY] `ImageEditor` — add Redact button + state |

**No other files change.** All existing features (chatbot, PDF, history, auto-OCR masking, alerts) are completely untouched.

---

## Verification Plan

### Automated
- Dev server (`npm run dev`) must show no TypeScript errors
- Browser console must show no runtime errors on load

### Manual
1. Upload any prescription image
2. "Redact" button appears in the Enhance Image toolbar (beside Crop / Scan / Reset)
3. Clicking "Redact" opens a full-screen modal with the image on a canvas
4. Mouse drag paints solid black over the image
5. Undo (Ctrl+Z or button) reverts one stroke at a time
6. "Clear Mask" restores original image on canvas
7. "Save Mask" closes modal and shows the redacted image in the preview
8. Clicking "Run AI Validation" runs OCR on the redacted image
9. The masked image (OCR + manual) is shown with privacy badge
10. "Send to Gemini →" sends only the masked image
11. Gemini analysis returns normally; chatbot, PDF, history all work
