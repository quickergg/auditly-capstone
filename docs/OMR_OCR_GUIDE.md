# OMR + OCR Pipeline — Continuation Guide

This guide picks up where `backend/python/omr_pipeline.py` leaves off. The skeleton works end-to-end against the Node.js orchestrator, but the **bubble grid coordinates are placeholders** — the team must calibrate them against real scans of `AnswerSheetv2.pdf` to hit the 96% accuracy target stated in Chapter 1.

---

## 1. Pipeline Overview

```
   captured photo / scan
            │
            ▼
   ┌──────────────────────┐
   │ 1. sheet detection   │  ← find the 4 corners of the page
   └──────────────────────┘
            │
            ▼
   ┌──────────────────────┐
   │ 2. perspective warp  │  ← deskew to a fixed 1240×1754 canvas
   └──────────────────────┘
            │
            ▼
   ┌──────────────────────┐
   │ 3. name OCR          │  ← Tesseract on the NAME field
   └──────────────────────┘
            │
            ▼
   ┌──────────────────────┐
   │ 4. bubble extraction │  ← per-item shade score for A..E
   └──────────────────────┘
            │
            ▼
   ┌──────────────────────┐
   │ 5. emit JSON         │  ← single line on stdout
   └──────────────────────┘
```

The Node side spawns the script with `child_process.spawn`, reads one JSON line, and writes the answers into `answer_sheets.extracted_answers`.

---

## 2. Sheet Detection (Step 1)

`detect_sheet_corners()` uses the standard contour-based approach:

1. Convert to grayscale, blur with 5×5 Gaussian.
2. Run Canny edge detection (thresholds 75/200 — tune if your lighting is bad).
3. Find external contours, sort by area, keep the top 5.
4. Approximate each with `cv2.approxPolyDP`. The first 4-vertex polygon is the page.

**Tuning checklist when this fails:**

- **Dark backgrounds** — Canny will fail; switch to adaptive thresholding (`cv2.adaptiveThreshold` with `ADAPTIVE_THRESH_GAUSSIAN_C`, `THRESH_BINARY`, blockSize 31, C 5).
- **Curled paper** — the contour may have 5+ vertices. Loosen the `0.02` epsilon to `0.04`.
- **Hand holding the sheet** — instruct users to lay it flat on a contrasting surface.

If detection fails, the skeleton falls back to using the whole image. That's fine for *scanned* uploads (already deskewed), but bad for phone captures.

---

## 3. Perspective Warp (Step 2)

`four_point_warp()` is already correct — don't change it. It maps the four detected corners onto a fixed 1240×1754 canvas (close to A4 at 150 DPI, which keeps text readable for OCR while staying small enough to process quickly).

---

## 4. Bubble Grid Calibration (Step 4) — THE MOST IMPORTANT STEP

The current `GRID` constants in `omr_pipeline.py` are best guesses. To calibrate:

### 4a. Save a debug copy of the warped image

Add this once, just for tuning:

```python
cv2.imwrite("debug_warped.png", warped)
```

Open `debug_warped.png` in any image editor that shows pixel coordinates (Preview on macOS, Paint.NET on Windows, or just the browser's DevTools after dragging the image in).

### 4b. Read off the 12 numbers you need

For **each of the three columns** (items 1–25, 26–50, 51–75), find:

| What | How to read it |
|------|----------------|
| `x_left` | x-pixel of the **left edge of the "A" bubble in row 1** of that column |
| `y_top` | y-pixel of the **top edge of the row-1 bubbles** of that column |
| `choice_width` | x-distance between the **A and B bubble centers** of the same row |
| `row_height` | y-distance between the **row 1 and row 2 bubble centers** |

Then plug those four numbers into the matching dict inside `GRID["columns"]`.

Also calibrate the NAME field rectangle: read off `x1, y1, x2, y2` from the warped image where the NAME line sits, and put those into `GRID["name_field"]`.

### 4c. Verify with debug overlays

Drop this at the bottom of `extract_answers()` for one calibration run:

```python
debug = cv2.cvtColor(warped_gray, cv2.COLOR_GRAY2BGR)
for col in GRID["columns"]:
    for row in range(25):
        y = col["y_top"] + row * col["row_height"]
        for ci in range(5):
            x = col["x_left"] + ci * col["choice_width"]
            w, h = col["choice_width"] - 6, col["row_height"] - 6
            cv2.rectangle(debug, (x, y), (x + w, y + h), (0, 255, 0), 1)
cv2.imwrite("debug_grid.png", debug)
```

Open `debug_grid.png`. Every green rectangle should sit exactly on top of one of the printed bubbles. If they drift across the page, your `choice_width` or `row_height` is off by 1–2 pixels — adjust and re-run.

### 4d. Alternative: auto-detect bubbles with Hough circles

If hand-tuning gets fiddly, replace the fixed grid with circle detection. This is more robust to printer scaling but slower:

```python
circles = cv2.HoughCircles(
    warped_gray, cv2.HOUGH_GRADIENT, dp=1, minDist=22,
    param1=50, param2=18, minRadius=10, maxRadius=18,
)
# Cluster the circle centers into 75 rows × 5 columns by k-means or sorting.
```

This works but requires writing the clustering code yourself. Stick with the fixed grid for the defense and switch to Hough only if accuracy stays under 90%.

---

## 5. Shade Threshold (Step 4 continued)

`shade_score()` returns the fraction of the bubble ROI that is dark after Otsu thresholding. The spec says **≥ 50% shaded counts as a valid mark**, which is `SHADE_THRESHOLD_RATIO = 0.50` in the code.

The current logic also rejects multi-mark items (when two bubbles are both shaded above 80% of the threshold). That's the safe default, but the team can change it to "pick the darkest" if requirements shift.

**If accuracy is low at 0.50:**

- Empty bubbles often score 0.10–0.15 (paper texture). That's fine.
- Pencil-shaded bubbles score 0.55–0.85 typically.
- Pen-shaded bubbles score 0.80–0.95.
- If students use light pencils, drop the threshold to 0.40.
- If the threshold is too low, half-erased marks get counted — keep it ≥ 0.40.

---

## 6. Name OCR (Step 3)

Tesseract is invoked with:

```python
pytesseract.image_to_string(crop, config="--psm 7 --oem 3")
```

- `--psm 7` = treat the image as a single line of text (correct for the NAME field).
- `--oem 3` = use the default LSTM engine.

**Preprocessing matters more than the config flags**. The skeleton already does adaptive thresholding before OCR. If accuracy is poor:

1. Increase the crop slightly (5–10 pixels of padding) — Tesseract dislikes text that touches the border.
2. Apply `cv2.dilate` with a 1×2 kernel to thicken thin strokes.
3. Resize the crop to 2× before OCR (`cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)`).
4. Use `--psm 8` (single word) if students only write last names.

The Node side does **fuzzy matching** (Levenshtein, threshold 0.78) against the class roster, so OCR doesn't need to be perfect. As long as the first 4–5 characters are right, the matcher will land on the correct student.

If matching still fails, the unmatched name is flagged and shows up in the **"Unmatched Names — Manual Review"** section of the Faculty Exam Detail page. The faculty member just picks the right student from a dropdown — no data lost.

---

## 7. Testing the Pipeline

Once calibrated, test directly from the command line before going through the UI:

```bash
cd backend
python python/omr_pipeline.py uploads/some_test_sheet.jpg
```

You should see one line of JSON on stdout, e.g.:

```json
{"extracted_name":"MARIA SANTOS","answers":[{"item":1,"answer":"A"},{"item":2,"answer":"C"},...]}
```

**If you don't get exactly one JSON line, the Node side will fail to parse it.** Make sure all `print` statements that aren't the final result use `file=sys.stderr`.

### Accuracy benchmark

To measure 96% accuracy per Chapter 1:

1. Print 20 blank `AnswerSheetv2.pdf`.
2. Have volunteers fill them out with known answers.
3. Scan or photograph each.
4. Run the pipeline against all 20 and compare `answers` to the ground truth.
5. Total correct / total items = accuracy.

Anything ≥ 0.96 across 20 sheets passes the spec. If you're at 0.85, check the bubble grid (step 4b–4c) — that's almost always where accuracy is lost.

---

## 8. Production Hardening (Post-Defense)

These are **not required for the defense** but worth doing for real deployment:

- **EasyOCR** instead of Tesseract for handwritten names — much better recall on Filipino names with diacritics, but heavier (PyTorch dependency).
- **Server-side queue** — if the team scans 200 sheets at once, spawning 200 Python processes will choke the server. Add a job queue (BullMQ or even just a sequential async queue in Node).
- **Pre-flight validation** — reject blurry images server-side before running OMR. Use Laplacian variance: `cv2.Laplacian(gray, cv2.CV_64F).var() < 100` means too blurry.
- **Versioned answer keys** — the schema already supports `key_version`; if a faculty member changes the key after sheets have been scored, you can re-score against the new version without losing the old results.
