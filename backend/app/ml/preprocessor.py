from dataclasses import dataclass
from io import BytesIO
from typing import Any

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
TARGET_SIZE = (224, 224)


@dataclass
class PreprocessedImageResult:
    width: int
    height: int
    mime_type: str
    quality_score: float
    quality_status: str  # good | fair | poor
    quality_issues: list[str]
    visual_metrics: dict[str, float]
    model_tensor: np.ndarray  # shape (1, 224, 224, 3), float32 in [-1, 1]


def validate_image_bytes(raw_bytes: bytes, max_size_bytes: int) -> str:
    """Validate uploaded bytes via size limits and Pillow decoding."""
    if not raw_bytes:
        raise ValueError("Empty file uploaded.")
    if len(raw_bytes) > max_size_bytes:
        raise ValueError(f"Image exceeds maximum allowed size ({max_size_bytes // (1024 * 1024)} MB).")

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img2:
            fmt = (img2.format or "").upper()
    except (UnidentifiedImageError, Exception) as exc:
        raise ValueError("Uploaded file is not a valid image.") from exc

    mime_map = {"JPEG": "image/jpeg", "JPG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
    if fmt not in mime_map:
        raise ValueError(f"Unsupported image format '{fmt}'. Allowed formats: JPEG, PNG, WEBP.")
    return mime_map[fmt]


def preprocess_and_assess_image(raw_bytes: bytes, max_size_bytes: int) -> PreprocessedImageResult:
    """Validate image, assess focus/lighting/subject quality, extract HSV leaf metrics, and build 224x224 tensor."""
    mime_type = validate_image_bytes(raw_bytes, max_size_bytes)

    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError("Unable to decode image buffer with OpenCV.")

    height, width = bgr.shape[:2]
    issues: list[str] = []

    if width < 96 or height < 96:
        issues.append("low_resolution")

    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if blur_var < 22.0:
        issues.append("too_blurry")

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    mean_v = float(np.mean(hsv[:, :, 2]))
    contrast = float(np.std(gray))
    if mean_v < 35.0:
        issues.append("too_dark")
    elif mean_v > 242.0 and contrast < 18.0:
        issues.append("overexposed")

    # Resize to 224x224 for normalized feature & CNN input
    resized_bgr = cv2.resize(bgr, TARGET_SIZE, interpolation=cv2.INTER_AREA)
    resized_rgb = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2RGB)
    resized_hsv = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2HSV)

    h = resized_hsv[:, :, 0]
    s = resized_hsv[:, :, 1]
    v = resized_hsv[:, :, 2]

    total_px = float(TARGET_SIZE[0] * TARGET_SIZE[1])

    # Chlorophyll green range in OpenCV HSV (H: 0..179)
    green_mask = (h >= 30) & (h <= 92) & (s >= 30) & (v >= 25)
    yellow_mask = (h >= 16) & (h < 30) & (s >= 40) & (v >= 45)
    brown_mask = (h >= 4) & (h < 20) & (s >= 30) & (v >= 20) & (v <= 175)
    dark_necrotic_mask = (v < 45) & (s < 110)
    white_powder_mask = (s <= 42) & (v >= 180)

    green_ratio = float(np.sum(green_mask) / total_px)
    yellow_ratio = float(np.sum(yellow_mask) / total_px)
    brown_ratio = float(np.sum(brown_mask) / total_px)
    necrotic_ratio = float(np.sum(dark_necrotic_mask) / total_px)
    white_ratio = float(np.sum(white_powder_mask) / total_px)

    edges = cv2.Canny(cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2GRAY), 70, 170)
    edge_density = float(np.sum(edges > 0) / total_px)

    plant_coverage = green_ratio + yellow_ratio + brown_ratio
    if plant_coverage < 0.04 and contrast < 16.0:
        issues.append("unclear_leaf_subject")

    # Compute quality score 0..1
    sharpness_score = min(1.0, blur_var / 140.0)
    exposure_score = 1.0 - min(1.0, abs(mean_v - 130.0) / 130.0)
    res_score = min(1.0, min(width, height) / 256.0)
    subject_score = min(1.0, plant_coverage / 0.25) if plant_coverage > 0.03 else 0.15
    quality_score = round(
        0.35 * sharpness_score + 0.25 * exposure_score + 0.20 * res_score + 0.20 * subject_score,
        3,
    )

    if any(code in issues for code in ("low_resolution", "too_dark", "overexposed", "unclear_leaf_subject")) or (
        "too_blurry" in issues and blur_var < 12.0
    ):
        quality_status = "poor"
    elif issues or quality_score < 0.5:
        quality_status = "fair"
    else:
        quality_status = "good"

    # MobileNetV2 normalization [-1, 1]
    tensor = (resized_rgb.astype(np.float32) / 127.5) - 1.0
    batch_tensor = np.expand_dims(tensor, axis=0)

    visual_metrics: dict[str, Any] = {
        "blur_variance": round(blur_var, 2),
        "mean_brightness": round(mean_v, 2),
        "contrast_std": round(contrast, 2),
        "green_ratio": round(green_ratio, 4),
        "yellow_ratio": round(yellow_ratio, 4),
        "brown_ratio": round(brown_ratio, 4),
        "necrotic_ratio": round(necrotic_ratio, 4),
        "white_powder_ratio": round(white_ratio, 4),
        "edge_density": round(edge_density, 4),
        "plant_coverage": round(plant_coverage, 4),
    }

    return PreprocessedImageResult(
        width=width,
        height=height,
        mime_type=mime_type,
        quality_score=quality_score,
        quality_status=quality_status,
        quality_issues=issues,
        visual_metrics=visual_metrics,
        model_tensor=batch_tensor,
    )
