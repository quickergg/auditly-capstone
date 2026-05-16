#!/usr/bin/env python3
"""
omr_pipeline.py — AUDITLY OMR + OCR pipeline.

USAGE
-----
    python omr_pipeline.py /absolute/path/to/answer_sheet.jpg

REQUIREMENTS
------------
    pip install opencv-python numpy pytesseract imutils
    # plus the Tesseract binary on your machine:
    #   Windows: https://github.com/UB-Mannheim/tesseract/wiki
    #   Linux:   sudo apt install tesseract-ocr
    #   macOS:   brew install tesseract

CONTRACT WITH NODE.JS
---------------------
    The script MUST print a single line of valid JSON to stdout, like:
        {"extracted_name":"MARIA SANTOS","answers":[{"item":1,"answer":"A"},...]}
    Any progress/debug logs must go to stderr, not stdout.

ANSWER SHEET FORMAT (per AnswerSheetv2.pdf)
-------------------------------------------
    - 75 items, three columns of 25 (items 1-25, 26-50, 51-75)
    - 5 choices per item: A, B, C, D, E
    - "NAME:" field at the top of the page
    - Optional fields: SUBJECT, SECTION, DATE, SCORE

THIS IS A STARTING SKELETON. The team must:
  1. Add the `four_point_transform` of the sheet edges (use cv2.findContours
     + cv2.approxPolyDP on the largest contour to find the page corners).
  2. Tune the bubble grid coordinates (or detect them via Hough circles)
     for your specific scan resolution.
  3. Train/tune the shading threshold so half-shaded ovals (>= 50% per spec)
     count as valid responses.

See OMR_OCR_GUIDE.md for the full algorithm walkthrough and tuning steps.
"""
import sys
import json
import os

import numpy as np
import cv2

try:
    import pytesseract
except ImportError:
    pytesseract = None  # script can still run for OMR-only debugging


# ============================================================
# Configuration — TUNE THESE FOR YOUR SCANS
# ============================================================
TARGET_WIDTH  = 1240   # the warped sheet is resized to this width before bubble detection
TARGET_HEIGHT = 1754   # ~A4 ratio at 150 DPI

# Approximate bubble-grid layout (3 columns × 25 rows × 5 choices)
# Coordinates are in the warped image's coordinate system.
# These are STARTING values you must verify against your scans.
GRID = {
    "name_field":   {"x1": 90,   "y1": 80,   "x2": 700,  "y2": 130},
    "columns": [
        # column 1: items 1..25
        {"start_item": 1,  "x_left": 90,  "row_height": 38, "y_top": 220, "choice_width": 38},
        # column 2: items 26..50
        {"start_item": 26, "x_left": 480, "row_height": 38, "y_top": 220, "choice_width": 38},
        # column 3: items 51..75
        {"start_item": 51, "x_left": 870, "row_height": 38, "y_top": 220, "choice_width": 38},
    ],
}
SHADE_THRESHOLD_RATIO = 0.50  # spec: >= 50% of the bubble shaded counts as valid


# ============================================================
# Helper functions
# ============================================================
def log(*a):
    print(*a, file=sys.stderr)


def order_corners(pts):
    """Order 4 points as top-left, top-right, bottom-right, bottom-left."""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]
    rect[2] = pts[np.argmax(s)]
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]
    rect[3] = pts[np.argmax(diff)]
    return rect


def four_point_warp(image, pts):
    rect = order_corners(pts)
    dst = np.array(
        [[0, 0], [TARGET_WIDTH - 1, 0], [TARGET_WIDTH - 1, TARGET_HEIGHT - 1], [0, TARGET_HEIGHT - 1]],
        dtype="float32",
    )
    M = cv2.getPerspectiveTransform(rect, dst)
    return cv2.warpPerspective(image, M, (TARGET_WIDTH, TARGET_HEIGHT))


def detect_sheet_corners(img):
    """Find the four corners of the answer sheet within a captured photo."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (5, 5), 0)
    edged = cv2.Canny(gray, 75, 200)

    cnts, _ = cv2.findContours(edged, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return None
    cnts = sorted(cnts, key=cv2.contourArea, reverse=True)[:5]
    for c in cnts:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4:
            return approx.reshape(4, 2)
    return None


def shade_score(roi):
    """How much of the ROI is shaded (0..1)."""
    if roi.size == 0:
        return 0.0
    _, thresh = cv2.threshold(roi, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    return float(np.count_nonzero(thresh)) / float(roi.size)


def extract_answers(warped_gray):
    """Iterate the configured grid and pick the most-shaded choice per item."""
    answers = []
    for col in GRID["columns"]:
        for row in range(25):
            item = col["start_item"] + row
            y = col["y_top"] + row * col["row_height"]
            scores = []
            for ci, letter in enumerate(["A", "B", "C", "D", "E"]):
                x = col["x_left"] + ci * col["choice_width"]
                w, h = col["choice_width"] - 6, col["row_height"] - 6
                roi = warped_gray[y:y + h, x:x + w]
                scores.append(shade_score(roi))
            best_idx = int(np.argmax(scores))
            best_score = scores[best_idx]
            # Multi-mark detection: if the second-best is also shaded, ambiguous
            sorted_scores = sorted(scores, reverse=True)
            if best_score >= SHADE_THRESHOLD_RATIO and (
                len(sorted_scores) < 2 or sorted_scores[1] < SHADE_THRESHOLD_RATIO * 0.8
            ):
                answers.append({"item": item, "answer": "ABCDE"[best_idx]})
            # else: leave that item blank (will be counted wrong, which is correct behavior)
    return answers


def extract_name(warped_gray):
    """OCR the NAME field at the top of the sheet."""
    if pytesseract is None:
        log("pytesseract not installed; skipping name extraction.")
        return None
    nf = GRID["name_field"]
    crop = warped_gray[nf["y1"]:nf["y2"], nf["x1"]:nf["x2"]]
    if crop.size == 0:
        return None
    # Light preprocessing helps for handwriting on lined paper
    crop = cv2.adaptiveThreshold(crop, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 31, 10)
    text = pytesseract.image_to_string(crop, config="--psm 7 --oem 3")
    text = " ".join(text.split())
    return text or None


# ============================================================
# Main
# ============================================================
def main(image_path):
    if not os.path.exists(image_path):
        raise FileNotFoundError(image_path)

    img = cv2.imread(image_path)
    if img is None:
        raise RuntimeError("Could not read image: " + image_path)

    corners = detect_sheet_corners(img)
    if corners is None:
        log("Sheet edges not found; using full image as-is.")
        warped = cv2.resize(img, (TARGET_WIDTH, TARGET_HEIGHT))
    else:
        warped = four_point_warp(img, corners)

    gray = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY)
    answers = extract_answers(gray)
    name = extract_name(gray)

    out = {"extracted_name": name, "answers": answers}
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "usage: omr_pipeline.py <image_path>"}))
        sys.exit(2)
    try:
        main(sys.argv[1])
    except Exception as e:
        log("FATAL:", e)
        # Still emit valid JSON so Node can parse it
        print(json.dumps({"error": str(e), "answers": []}))
        sys.exit(1)
