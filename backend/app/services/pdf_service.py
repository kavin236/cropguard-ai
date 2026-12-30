from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fpdf import FPDF

from app.config import settings
from app.data.translations import LANGUAGE_META, t_backend

LINUX_NOTO_BY_LANG = {
    "en": Path("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"),
    "ta": Path("/usr/share/fonts/truetype/noto/NotoSansTamil-Regular.ttf"),
    "ml": Path("/usr/share/fonts/truetype/noto/NotoSansMalayalam-Regular.ttf"),
    "te": Path("/usr/share/fonts/truetype/noto/NotoSansTelugu-Regular.ttf"),
    "hi": Path("/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf"),
}

FONT_CANDIDATES = [
    Path(r"C:\Windows\Fonts\Nirmala.ttc"),
    Path(__file__).resolve().parent.parent.parent / "assets" / "fonts" / "Nirmala.ttc",
]


def _resolve_unicode_font(lang: str) -> tuple[Path | None, Path | None]:
    lang_font = LINUX_NOTO_BY_LANG.get(lang)
    latin_font = LINUX_NOTO_BY_LANG["en"]
    if lang_font and lang_font.exists():
        return lang_font, (latin_font if latin_font.exists() and latin_font != lang_font else None)
    for p in FONT_CANDIDATES:
        if p.exists():
            return p, None
    if latin_font.exists():
        return latin_font, None
    return None, None


def generate_diagnosis_pdf(
    diagnosis: dict[str, Any],
    farmer_name: str,
    location_label: str,
    crop_display: str,
    field_name: str,
    image_abs_path: str | None,
    language: str = "en",
) -> Path:
    """Generate a clean multilingual PDF report supporting English, Tamil, Malayalam, Telugu & Hindi."""
    lang = language if language in LANGUAGE_META else "en"
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(12, 12, 12)
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    font_path, latin_fallback = _resolve_unicode_font(lang)
    use_unicode = False
    if font_path is not None:
        try:
            pdf.add_font("CropUnicode", "", str(font_path))
            if latin_fallback is not None:
                pdf.add_font("CropLatin", "", str(latin_fallback))
                pdf.set_fallback_fonts(["CropLatin"])
            pdf.set_text_shaping(True)
            pdf.set_font("CropUnicode", size=11)
            use_unicode = True
        except Exception:
            use_unicode = False

    if not use_unicode:
        pdf.set_font("Helvetica", size=11)

    def set_sz(size: int, bold: bool = False):
        if use_unicode:
            pdf.set_font("CropUnicode", size=size)
        else:
            pdf.set_font("Helvetica", "B" if bold else "", size=size)

    def safe_txt(text: str) -> str:
        if use_unicode:
            return str(text)
        return str(text).encode("latin-1", "replace").decode("latin-1")

    content_w = 186.0  # 210 - 12 - 12

    # Branded Header Bar
    pdf.set_fill_color(6, 95, 70)
    pdf.rect(0, 0, 210, 28, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_xy(12, 7)
    set_sz(14, bold=True)
    pdf.multi_cell(content_w, 6.5, safe_txt(t_backend(lang, "report_title")))
    pdf.set_x(12)
    set_sz(9)
    pdf.multi_cell(content_w, 5.5, safe_txt(t_backend(lang, "team_credit")))

    pdf.set_xy(12, 33)
    pdf.set_text_color(20, 35, 28)

    # Mode / Certainty Notice Banner
    is_demo = bool(diagnosis.get("is_demo_output", True))
    certainty = diagnosis.get("certainty_status", "confirmed")
    if is_demo:
        pdf.set_fill_color(254, 243, 199)
        pdf.set_draw_color(217, 119, 6)
        banner_text = t_backend(lang, "demo_banner")
    else:
        pdf.set_fill_color(209, 250, 229)
        pdf.set_draw_color(5, 150, 105)
        banner_text = t_backend(lang, "trained_banner")

    set_sz(9)
    pdf.set_x(12)
    pdf.multi_cell(content_w, 5.2, safe_txt(banner_text), border=1, fill=True)
    pdf.ln(3)

    if certainty == "uncertain":
        pdf.set_fill_color(254, 226, 226)
        pdf.set_draw_color(220, 38, 38)
        pdf.set_x(12)
        pdf.multi_cell(content_w, 5.2, safe_txt(t_backend(lang, "uncertain_banner")), border=1, fill=True)
        pdf.ln(3)

    def section_heading(title: str):
        pdf.set_x(12)
        pdf.set_fill_color(236, 253, 245)
        pdf.set_text_color(6, 78, 59)
        set_sz(11, bold=True)
        pdf.multi_cell(content_w, 7.0, safe_txt(title), fill=True)
        pdf.set_text_color(30, 41, 59)
        pdf.ln(1.5)

    def kv_row(k: str, v: str):
        set_sz(9.5)
        if pdf.get_y() > 265:
            pdf.add_page()
        y_start = pdf.get_y()
        pdf.set_xy(12, y_start)
        pdf.multi_cell(66, 5.5, safe_txt(f"{k}:"))
        y_after_k = pdf.get_y()
        pdf.set_xy(80, y_start)
        pdf.multi_cell(118, 5.5, safe_txt(v))
        y_after_v = pdf.get_y()
        pdf.set_xy(12, max(y_after_k, y_after_v) + 0.5)

    section_heading(t_backend(lang, "farmer_details"))
    kv_row(t_backend(lang, "farmer_name"), farmer_name)
    kv_row(t_backend(lang, "location"), location_label or "-")
    kv_row(t_backend(lang, "crop_name"), crop_display)
    kv_row(t_backend(lang, "field_name"), field_name or "-")
    dt_str = str(diagnosis.get("created_at") or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))
    kv_row(t_backend(lang, "report_date"), dt_str)
    pdf.ln(2)

    if image_abs_path and Path(image_abs_path).exists():
        section_heading(t_backend(lang, "uploaded_image"))
        try:
            y_before = pdf.get_y()
            if y_before > 225:
                pdf.add_page()
                y_before = pdf.get_y()
            pdf.image(image_abs_path, x=14, y=y_before, w=54)
            pdf.set_xy(12, y_before + 44)
        except Exception:
            pass
        pdf.ln(2)

    section_heading(t_backend(lang, "diagnosis_summary"))
    conf_pct = round(float(diagnosis.get("confidence_score", 0.0)) * 100, 1)
    sev_key = f"severity_{diagnosis.get('severity_level', 'None')}"
    cert_key = f"certainty_{certainty}"
    kv_row(t_backend(lang, "predicted_condition"), str(diagnosis.get("predicted_label", "-")))
    kv_row(t_backend(lang, "category"), str(diagnosis.get("disease_category", "-")))
    kv_row(t_backend(lang, "confidence"), f"{conf_pct}%")
    kv_row(t_backend(lang, "severity"), t_backend(lang, sev_key))
    kv_row(t_backend(lang, "certainty"), t_backend(lang, cert_key))
    pdf.ln(2)

    cond = diagnosis.get("field_conditions") or {}
    if cond:
        section_heading(t_backend(lang, "environmental_conditions"))
        cond_str = (
            f"{cond.get('temperature_c', '-')}°C | "
            f"{cond.get('humidity_pct', '-')}% RH | "
            f"{cond.get('rainfall_mm', '0')} mm | "
            f"{cond.get('soil_condition', '-')} | "
            f"{cond.get('growth_stage', '-')}"
        )
        set_sz(9.5)
        pdf.set_x(12)
        pdf.multi_cell(content_w, 5.5, safe_txt(cond_str))
        pdf.ln(2)

    def bullet_section(title_key: str, items: list[str]):
        if not items:
            return
        section_heading(t_backend(lang, title_key))
        set_sz(9.5)
        for item in items:
            pdf.set_x(12)
            pdf.multi_cell(content_w, 5.5, safe_txt(f"• {item}"))
        pdf.ln(2)

    bullet_section("symptoms_observed", diagnosis.get("symptoms_detected") or [])
    bullet_section("contributing_factors", diagnosis.get("contributing_conditions") or [])
    bullet_section("recommended_steps", diagnosis.get("recommendations") or [])
    bullet_section("prevention_guidance", diagnosis.get("prevention_guidance") or [])
    bullet_section("monitoring_suggestions", diagnosis.get("monitoring_suggestions") or [])

    pdf.ln(3)
    pdf.set_draw_color(180, 190, 185)
    y_line = pdf.get_y()
    pdf.line(12, y_line, 198, y_line)
    pdf.ln(2)
    set_sz(8.5)
    pdf.set_text_color(80, 90, 85)
    pdf.set_x(12)
    pdf.multi_cell(content_w, 4.8, safe_txt(t_backend(lang, "disclaimer")))

    diag_id = diagnosis.get("id", "scan")
    out_file = settings.REPORTS_DIR / f"cropguard_report_{diag_id}_{lang}.pdf"
    pdf.output(str(out_file))
    return out_file
