import json
import time
from pathlib import Path
from typing import Any, Optional

import numpy as np

from app.config import settings
from app.data.agricultural_catalog import DISEASES_DATA, PESTS_DATA
from app.ml.model_architecture import (
    PEST_CORE_CLASSES,
    PLANTVILLAGE_CORE_CLASSES,
    is_tensorflow_available,
    load_trained_keras_model,
)
from app.ml.preprocessor import PreprocessedImageResult, preprocess_and_assess_image


def _disease_by_key(key: str) -> dict[str, Any]:
    for item in DISEASES_DATA:
        if item["disease_key"] == key:
            return item
    return DISEASES_DATA[-1]  # uncertain_leaf_stress


def _pest_by_key(key: str) -> dict[str, Any]:
    for item in PESTS_DATA:
        if item["pest_key"] == key:
            return item
    return PESTS_DATA[0]


def _map_plantvillage_label_to_key(label: str) -> str:
    low = label.lower()
    if "healthy" in low:
        return "healthy_leaf"
    if "rice" in low and "blast" in low:
        return "rice_blast"
    if "rice" in low and "bacterial" in low:
        return "rice_bacterial_blight"
    if "late_blight" in low:
        return "tomato_late_blight"
    if "early_blight" in low or "spot" in low:
        return "tomato_early_blight"
    if "powdery" in low:
        return "chili_powdery_mildew"
    if "curl" in low or "mosaic" in low:
        return "tomato_leaf_curl"
    return "uncertain_leaf_stress"


class CropGuardInferenceService:
    """
    Independent AI inference interface supporting:
    1) Trained TensorFlow/Keras .keras/.h5 model weights when configured at CROPGUARD_MODEL_PATH.
    2) Clearly labelled Demo / Deterministic OpenCV Visual Analysis Mode when weights are absent.
    """

    def __init__(self) -> None:
        self._disease_model = None
        self._disease_classes: dict[str, str] = {}
        self._pest_model = None
        self._pest_classes: dict[str, str] = {}
        self._model_card: dict[str, Any] = {}
        self._load_models()

    def _load_models(self) -> None:
        model_path = Path(settings.CROPGUARD_MODEL_PATH) if settings.CROPGUARD_MODEL_PATH else None
        if model_path and model_path.exists():
            self._disease_model = load_trained_keras_model(str(model_path))
            map_path = (
                Path(settings.CROPGUARD_CLASS_MAP_PATH)
                if settings.CROPGUARD_CLASS_MAP_PATH
                else model_path.parent / "class_indices.json"
            )
            if map_path.exists():
                self._disease_classes = json.loads(map_path.read_text(encoding="utf-8"))
            card_path = model_path.parent / "model_card.json"
            if card_path.exists():
                self._model_card = json.loads(card_path.read_text(encoding="utf-8"))

        pest_path = Path(settings.CROPGUARD_PEST_MODEL_PATH) if settings.CROPGUARD_PEST_MODEL_PATH else None
        if pest_path and pest_path.exists():
            self._pest_model = load_trained_keras_model(str(pest_path))
            pmap_path = (
                Path(settings.CROPGUARD_PEST_CLASS_MAP_PATH)
                if settings.CROPGUARD_PEST_CLASS_MAP_PATH
                else pest_path.parent / "pest_class_indices.json"
            )
            if pmap_path.exists():
                self._pest_classes = json.loads(pmap_path.read_text(encoding="utf-8"))

    def get_model_status(self) -> dict[str, Any]:
        disease_loaded = self._disease_model is not None
        pest_loaded = self._pest_model is not None
        return {
            "tensorflow_installed": is_tensorflow_available(),
            "disease_model_loaded": disease_loaded,
            "pest_model_loaded": pest_loaded,
            "active_mode": "trained_model" if disease_loaded else "demo_mode",
            "model_version": self._model_card.get("architecture", "OpenCV Visual Heuristic + Rule Baseline (Demo Mode)"),
            "confidence_threshold": settings.CONFIDENCE_THRESHOLD,
            "supported_disease_classes": list(self._disease_classes.values()) if self._disease_classes else PLANTVILLAGE_CORE_CLASSES,
            "supported_pest_classes": list(self._pest_classes.values()) if self._pest_classes else PEST_CORE_CLASSES,
            "validation_accuracy": self._model_card.get("validation_accuracy", None),
            "validation_loss": self._model_card.get("validation_loss", None),
            "note": (
                "Trained TensorFlow/Keras weights active."
                if disease_loaded
                else "No trained .keras/.h5 weight file configured in CROPGUARD_MODEL_PATH. Running clearly labelled Demo Mode using deterministic OpenCV leaf metrics."
            ),
        }

    def analyze_crop_images(
        self,
        image_bytes_list: list[bytes],
        crop_type: str,
        symptoms: list[str],
        field_conditions: dict[str, Any],
        language: str = "en",
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        assessed: list[PreprocessedImageResult] = [
            preprocess_and_assess_image(b, max_bytes) for b in image_bytes_list
        ]

        # Check overall image quality across uploaded images
        poor_count = sum(1 for a in assessed if a.quality_status == "poor")
        avg_quality = float(np.mean([a.quality_score for a in assessed]))
        merged_issues = sorted({issue for a in assessed for issue in a.quality_issues})

        if poor_count == len(assessed):
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return {
                "status": "poor_image",
                "inference_mode": "trained_model" if self._disease_model else "demo_mode",
                "is_demo_output": self._disease_model is None,
                "certainty_status": "poor_image",
                "quality_status": "poor",
                "quality_score": round(avg_quality, 3),
                "quality_issues": merged_issues,
                "assessed_images": assessed,
                "latency_ms": latency_ms,
                "confidence_score": 0.0,
                "disease_key": "uncertain_leaf_stress",
                "predicted_label": "Clearer Image Required",
                "disease_category": "Uncertain",
                "severity_level": "None",
                "symptoms_detected": [],
                "contributing_conditions": [],
                "recommendations": [],
                "prevention_guidance": [],
                "monitoring_suggestions": [],
            }

        # Aggregate OpenCV visual metrics across valid images
        valid_imgs = [a for a in assessed if a.quality_status != "poor"] or assessed
        avg_metrics = {
            k: round(float(np.mean([img.visual_metrics[k] for img in valid_imgs])), 4)
            for k in valid_imgs[0].visual_metrics
        }

        if self._disease_model is not None:
            # Real TensorFlow/Keras batch prediction
            batch = np.vstack([img.model_tensor for img in valid_imgs])
            preds = self._disease_model.predict(batch, verbose=0)
            mean_probs = np.mean(preds, axis=0)
            top_idx = int(np.argmax(mean_probs))
            confidence = round(float(mean_probs[top_idx]), 4)
            raw_label = self._disease_classes.get(str(top_idx), f"Class_{top_idx}")
            disease_key = _map_plantvillage_label_to_key(raw_label)
            inference_mode = "trained_model"
            is_demo = False
        else:
            # Clearly labelled deterministic OpenCV visual + symptom heuristic (NO random numbers)
            disease_key, confidence = self._deterministic_demo_disease_score(
                crop_type=crop_type,
                symptoms=symptoms,
                field_conditions=field_conditions,
                metrics=avg_metrics,
                avg_quality=avg_quality,
            )
            inference_mode = "demo_mode"
            is_demo = True

        if confidence < settings.CONFIDENCE_THRESHOLD:
            certainty_status = "uncertain"
            if disease_key != "healthy_leaf" and confidence < 0.48:
                disease_key = "uncertain_leaf_stress"
        else:
            certainty_status = "confirmed"

        profile = _disease_by_key(disease_key)
        lang = language if language in ("en", "ta", "ml", "te", "hi") else "en"
        predicted_label = profile["names"].get(lang, profile["names"]["en"])

        lesion_burden = avg_metrics["brown_ratio"] + avg_metrics["necrotic_ratio"] + avg_metrics["white_powder_ratio"]
        if disease_key == "healthy_leaf":
            severity = "None"
        elif lesion_burden > 0.22 or len(symptoms) >= 4:
            severity = "High"
        elif lesion_burden > 0.08 or len(symptoms) >= 2:
            severity = "Moderate"
        else:
            severity = "Low"

        contributing = self._derive_contributing_conditions(field_conditions, avg_metrics, lang)
        detected_symptoms = self._derive_visual_symptoms(avg_metrics, symptoms, lang)
        monitoring = self._derive_monitoring_suggestions(disease_key, certainty_status, lang)

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {
            "status": "ok",
            "inference_mode": inference_mode,
            "is_demo_output": is_demo,
            "certainty_status": certainty_status,
            "quality_status": "fair" if merged_issues else "good",
            "quality_score": round(avg_quality, 3),
            "quality_issues": merged_issues,
            "assessed_images": assessed,
            "avg_visual_metrics": avg_metrics,
            "disease_key": disease_key,
            "predicted_label": predicted_label,
            "disease_category": profile["category"],
            "confidence_score": round(confidence, 4),
            "severity_level": severity,
            "symptoms_detected": detected_symptoms,
            "contributing_conditions": contributing,
            "recommendations": profile["next_steps"].get(lang, profile["next_steps"]["en"]),
            "prevention_guidance": profile["prevention"].get(lang, profile["prevention"]["en"]),
            "monitoring_suggestions": monitoring,
            "description": profile["descriptions"].get(lang, profile["descriptions"]["en"]),
            "source_reference": profile.get("source_reference", "PlantVillage / ICAR"),
            "latency_ms": latency_ms,
        }

    def _deterministic_demo_disease_score(
        self,
        crop_type: str,
        symptoms: list[str],
        field_conditions: dict[str, Any],
        metrics: dict[str, float],
        avg_quality: float,
    ) -> tuple[str, float]:
        """Deterministic OpenCV visual color/lesion + symptom + weather scoring (never random)."""
        green = metrics["green_ratio"]
        yellow = metrics["yellow_ratio"]
        brown = metrics["brown_ratio"] + metrics["necrotic_ratio"]
        white = metrics["white_powder_ratio"]
        humidity = float(field_conditions.get("humidity_pct", 65) or 65)
        temp = float(field_conditions.get("temperature_c", 27) or 27)
        rainfall = float(field_conditions.get("rainfall_mm", 0) or 0)
        sym_set = set(symptoms)

        # 1. White powdery pattern
        if "white_powder" in sym_set or white > 0.14:
            score = min(0.86, 0.54 + white * 1.4 + (0.14 if "white_powder" in sym_set else 0.0))
            return "chili_powdery_mildew", score

        # 2. Curling + viral cue
        if "leaf_curling" in sym_set and brown < 0.09:
            score = min(0.83, 0.56 + (0.12 if yellow > 0.08 else 0.0) + (0.10 if crop_type in ("tomato", "chili", "cotton") else 0.0))
            return "tomato_leaf_curl", score

        # 3. Rice-specific patterns
        if crop_type == "rice":
            if brown > 0.05 or "brown_spots" in sym_set:
                if humidity >= 78 or rainfall > 5:
                    score = min(0.87, 0.58 + brown * 1.5 + (0.12 if "brown_spots" in sym_set else 0.0))
                    return "rice_blast", score
                if "yellowing_leaves" in sym_set or yellow > 0.12:
                    score = min(0.84, 0.55 + yellow * 0.9 + brown * 0.8)
                    return "rice_bacterial_blight", score
                return "rice_blast", min(0.79, 0.52 + brown * 1.3)

        # 4. Brown / dark blight lesions (Tomato / Potato / general)
        if brown > 0.055 or "brown_spots" in sym_set or "wilting" in sym_set:
            if (humidity >= 80 or rainfall >= 10) and temp <= 26:
                score = min(0.88, 0.56 + brown * 1.5 + (0.12 if "brown_spots" in sym_set else 0.0))
                return "tomato_late_blight", score
            score = min(0.86, 0.55 + brown * 1.4 + (0.12 if "brown_spots" in sym_set else 0.0) + (0.06 if yellow > 0.07 else 0.0))
            return "tomato_early_blight", score

        # 5. Generalized chlorosis without brown spots
        if yellow > 0.12 or ("yellowing_leaves" in sym_set and len(sym_set) == 1):
            score = min(0.81, 0.54 + yellow * 1.1 + (0.10 if "yellowing_leaves" in sym_set else 0.0))
            return "nutrient_chlorosis", score

        # 6. Healthy green foliage
        if green >= 0.25 and brown < 0.04 and yellow < 0.08 and not (sym_set - {"other"}):
            score = min(0.91, 0.62 + green * 0.45 + avg_quality * 0.08)
            return "healthy_leaf", score

        # 7. Ambiguous / low confidence
        if green >= 0.18 and not sym_set:
            return "healthy_leaf", 0.61
        return "uncertain_leaf_stress", 0.44

    def _derive_contributing_conditions(self, cond: dict[str, Any], metrics: dict[str, float], lang: str) -> list[str]:
        factors: list[str] = []
        hum = float(cond.get("humidity_pct", 0) or 0)
        temp = float(cond.get("temperature_c", 0) or 0)
        rain = float(cond.get("rainfall_mm", 0) or 0)
        soil = str(cond.get("soil_condition", "") or "")

        templates = {
            "en": {
                "high_hum": f"High relative humidity ({hum:.0f}%) prolongs leaf wetness and favors fungal spore germination.",
                "rain": f"Recent rainfall ({rain:.1f} mm) increases splash dispersal of pathogens from soil to lower leaves.",
                "temp": f"Warm ambient temperature ({temp:.1f}°C) accelerates disease cycle progression.",
                "soil": f"Reported soil condition ({soil}) may influence root oxygen and plant stress.",
                "lesion": f"Visual leaf analysis measured {metrics['brown_ratio']*100:.1f}% brown lesion area and {metrics['yellow_ratio']*100:.1f}% chlorosis.",
            },
            "ta": {
                "high_hum": f"அதிக ஈரப்பதம் ({hum:.0f}%) இலைகளில் நீண்ட நேரம் ஈரத்தைத் தக்கவைத்து பூஞ்சை வளர்ச்சியைத் தூண்டுகிறது.",
                "rain": f"சமீபத்திய மழை ({rain:.1f} மி.மீ) மண்ணில் இருந்து இலைகளுக்கு நோய்க்கிருமி தெறிக்கக் காரணமாகலாம்.",
                "temp": f"வெப்பநிலை ({temp:.1f}°C) நோய் சுழற்சியை விரைவுபடுத்தலாம்.",
                "soil": f"மண் நிலை ({soil}) வேர் அழுத்தத்தை பாதிக்கலாம்.",
                "lesion": f"பட ஆய்வில் {metrics['brown_ratio']*100:.1f}% பழுப்புப் புள்ளி மற்றும் {metrics['yellow_ratio']*100:.1f}% மஞ்சள் நிறம் கண்டறியப்பட்டது.",
            },
            "ml": {
                "high_hum": f"ഉയർന്ന അന്തരീക്ഷ ഈർപ്പം ({hum:.0f}%) ഫംഗസ് വളർച്ചയ്ക്ക് അനുകൂലമാണ്.",
                "rain": f"അടുത്തിടെയുള്ള മഴ ({rain:.1f} മി.മീ) മണ്ണിൽ നിന്ന് രോഗാണുക്കൾ ഇലകളിലേക്ക് തെറിക്കാൻ കാരണമാകുന്നു.",
                "temp": f"താപനില ({temp:.1f}°C) രോഗവ്യാപനം വേഗത്തിലാക്കാം.",
                "soil": f"മണ്ണിന്റെ അവസ്ഥ ({soil}) ചെടിയുടെ ആരോഗ്യത്തെ സ്വാധീനിച്ചേക്കാം.",
                "lesion": f"ദൃശ്യ വിശകലനത്തിൽ {metrics['brown_ratio']*100:.1f}% തവിട്ട് പാടുകളും {metrics['yellow_ratio']*100:.1f}% മഞ്ഞളിപ്പും കണ്ടെത്തി.",
            },
            "te": {
                "high_hum": f"అధిక తేమ ({hum:.0f}%) ఆకులపై తడిని పెంచి శిలీంధ్ర వ్యాప్తిని ప్రోత్సహిస్తుంది.",
                "rain": f"ఇటీవలి వర్షపాతం ({rain:.1f} మి.మీ) నేల నుండి ఆకులకు వ్యాధికారకాలు చేరడానికి కారణం కావచ్చు.",
                "temp": f"ఉష్ణోగ్రత ({temp:.1f}°C) వ్యాధి వేగాన్ని పెంచవచ్చు.",
                "soil": f"నేల స్థితి ({soil}) మొక్క ఒత్తిడిపై ప్రభావం చూపవచ్చు.",
                "lesion": f"చిత్ర విశ్లేషణలో {metrics['brown_ratio']*100:.1f}% గోధుమ మచ్చలు, {metrics['yellow_ratio']*100:.1f}% పసుపు రంగు కనిపించింది.",
            },
            "hi": {
                "high_hum": f"उच्च नमी ({hum:.0f}%) पत्तियों पर गीलापन बढ़ाकर फफूंद के फैलाव को बढ़ावा देती है।",
                "rain": f"हाल की वर्षा ({rain:.1f} मिमी) मिट्टी से निचली पत्तियों तक रोग के छींटे पहुंचा सकती है।",
                "temp": f"तापमान ({temp:.1f}°C) रोग चक्र की गति को प्रभावित कर सकता है।",
                "soil": f"रिपोर्ट की गई मिट्टी की स्थिति ({soil}) पौधे के तनाव को प्रभावित कर सकती है।",
                "lesion": f"छवि विश्लेषण में {metrics['brown_ratio']*100:.1f}% भूरे धब्बे और {metrics['yellow_ratio']*100:.1f}% पीलापन मापा गया।",
            },
        }
        t = templates.get(lang, templates["en"])
        if hum >= 75:
            factors.append(t["high_hum"])
        if rain > 2:
            factors.append(t["rain"])
        if temp >= 24:
            factors.append(t["temp"])
        if soil:
            factors.append(t["soil"])
        factors.append(t["lesion"])
        return factors

    def _derive_visual_symptoms(self, metrics: dict[str, float], selected: list[str], lang: str) -> list[str]:
        out: list[str] = list(selected)
        cues = {
            "en": {
                "brown": "Visual brown/necrotic spotting detected in leaf region",
                "yellow": "Chlorotic yellowing detected across foliage",
                "white": "Pale/white surface patch texture detected",
                "green": "Predominant chlorophyll green foliage detected",
            },
            "ta": {
                "brown": "இலையில் பழுப்பு/கருகல் புள்ளிகள் காட்சியில் கண்டறியப்பட்டன",
                "yellow": "இலையில் மஞ்சள் நிற வெளிறல் கண்டறியப்பட்டது",
                "white": "இலை மேற்பரப்பில் வெளிறிய வெள்ளைப் படிவு கண்டறியப்பட்டது",
                "green": "ஆரோக்கியமான பச்சைய நிறம் பெரும்பாலும் உள்ளது",
            },
            "ml": {
                "brown": "ഇലയിൽ തവിട്ട്/കറുത്ത പാടുകൾ കണ്ടെത്തി",
                "yellow": "ഇലകളിൽ മഞ്ഞളിപ്പ് കണ്ടെത്തി",
                "white": "ഇലയുടെ ഉപരിതലത്തിൽ വെളുത്ത പാടുകൾ കണ്ടെത്തി",
                "green": "പ്രധാനമായും പച്ച നിറമുള്ള ആരോഗ്യകരമായ ഇല",
            },
            "te": {
                "brown": "ఆకుపై గోధుమ రంగు మచ్చలు గుర్తించబడ్డాయి",
                "yellow": "ఆకులలో పసుపు రంగు మార్పు గుర్తించబడింది",
                "white": "ఆకు ఉపరితలంపై తెల్లటి మచ్చల ఆకృతి కనిపించింది",
                "green": "ఎక్కువ భాగం ఆకుపచ్చ ఆరోగ్యకరమైన రంగు ఉంది",
            },
            "hi": {
                "brown": "पत्ती पर भूरे/कटे धब्बों के दृश्य संकेत मिले",
                "yellow": "पत्ती में पीलेपन (क्लोरॉसिस) के दृश्य संकेत मिले",
                "white": "सतह पर सफेद चूर्ण जैसे धब्बे पाए गए",
                "green": "पत्ती में मुख्यतः हरा क्लोरोफिल रंग मौजूद है",
            },
        }.get(lang, {})

        if metrics["brown_ratio"] + metrics["necrotic_ratio"] > 0.05 and cues.get("brown"):
            out.append(cues["brown"])
        if metrics["yellow_ratio"] > 0.08 and cues.get("yellow"):
            out.append(cues["yellow"])
        if metrics["white_powder_ratio"] > 0.12 and cues.get("white"):
            out.append(cues["white"])
        if metrics["green_ratio"] > 0.30 and cues.get("green"):
            out.append(cues["green"])
        return out

    def _derive_monitoring_suggestions(self, disease_key: str, certainty: str, lang: str) -> list[str]:
        msg = {
            "en": [
                "Re-scan the same marked plants in 3 to 5 days to track lesion progression.",
                "Monitor morning dew duration and humidity after irrigation or rain.",
                "Request an Expert Review or visit your local KVK if symptoms spread rapidly."
                if certainty == "uncertain" or disease_key != "healthy_leaf"
                else "Keep weekly photo logs in CropGuard Diagnosis History for seasonal comparison.",
            ],
            "ta": [
                "நோய் மாற்றத்தைக் கண்காணிக்க 3 முதல் 5 நாட்களில் அதே செடியை மீண்டும் படம் பிடித்து ஆய்வு செய்யவும்.",
                "மழை அல்லது நீர்ப்பாசனத்திற்குப் பிறகு காலை பனி மற்றும் ஈரப்பதத்தைக் கவனிக்கவும்.",
                "அறிகுறிகள் வேகமாகப் பரவினால் நிபுணர் ஆய்வு கோரவும் அல்லது KVK-வை அணுகவும்.",
            ],
            "ml": [
                "3 മുതൽ 5 ദിവസത്തിനുള്ളിൽ അതേ ചെടി വീണ്ടും സ്കാൻ ചെയ്ത് മാറ്റങ്ങൾ പരിശോധിക്കുക.",
                "മഴയ്ക്കും നനയ്ക്കും ശേഷം രാവിലെയുള്ള ഈർപ്പം നിരീക്ഷിക്കുക.",
                "രോഗലക്ഷണങ്ങൾ വേഗത്തിൽ പടരുകയാണെങ്കിൽ വിദഗ്ധ അവലോകനം അഭ്യർത്ഥിക്കുക.",
            ],
            "te": [
                "వ్యాధి మార్పును గమనించడానికి 3 నుండి 5 రోజుల్లో అదే మొక్కను మళ్లీ స్కాన్ చేయండి.",
                "వర్షం లేదా నీటిపారుదల తర్వాత ఉదయం తేమను పర్యవేక్షించండి.",
                "లక్షణాలు వేగంగా వ్యాపిస్తే నిపుణుల సమీక్ష అభ్యర్థించండి లేదా KVKని సంప్రదించండి.",
            ],
            "hi": [
                "लक्षणों में बदलाव देखने के लिए 3 से 5 दिनों में उन्हीं चिह्नित पौधों की पुनः जांच करें।",
                "सिंचाई या बारिश के बाद सुबह की ओस व नमी पर नजर रखें।",
                "लक्षण तेजी से फैलने पर विशेषज्ञ समीक्षा का अनुरोध करें या स्थानीय KVK जाएं।",
            ],
        }
        return msg.get(lang, msg["en"])

    def analyze_pest_image(
        self,
        image_bytes: bytes,
        crop_type: str,
        notes: str = "",
        language: str = "en",
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        assessed = preprocess_and_assess_image(image_bytes, max_bytes)
        if assessed.quality_status == "poor":
            return {
                "status": "poor_image",
                "inference_mode": "trained_model" if self._pest_model else "demo_mode",
                "is_demo_output": self._pest_model is None,
                "certainty_status": "poor_image",
                "assessed": assessed,
                "confidence_score": 0.0,
                "pest_key": "aphids",
                "pest_name": "Clearer Image Required",
                "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            }

        lang = language if language in ("en", "ta", "ml", "te", "hi") else "en"
        if self._pest_model is not None:
            preds = self._pest_model.predict(assessed.model_tensor, verbose=0)[0]
            top_idx = int(np.argmax(preds))
            confidence = round(float(preds[top_idx]), 4)
            pest_key = self._pest_classes.get(str(top_idx), PEST_CORE_CLASSES[top_idx % len(PEST_CORE_CLASSES)])
            inference_mode = "trained_model"
            is_demo = False
        else:
            # Deterministic pest heuristic using visual contrast, white patch, edge holes + crop/notes
            low_notes = notes.lower()
            m = assessed.visual_metrics
            if "borer" in low_notes or "stem" in low_notes or (crop_type == "rice" and m["yellow_ratio"] > 0.1):
                pest_key = "rice_stem_borer"
                confidence = 0.72
            elif "worm" in low_notes or "hole" in low_notes or (crop_type == "maize" and m["edge_density"] > 0.08):
                pest_key = "fall_armyworm"
                confidence = 0.74
            elif "white" in low_notes or m["white_powder_ratio"] > 0.12:
                pest_key = "whitefly"
                confidence = min(0.80, 0.58 + m["white_powder_ratio"] * 0.9)
            else:
                pest_key = "aphids"
                confidence = min(0.76, 0.56 + m["edge_density"] * 1.1)
            inference_mode = "demo_mode"
            is_demo = True

        certainty = "confirmed" if confidence >= settings.CONFIDENCE_THRESHOLD else "uncertain"
        pest = _pest_by_key(pest_key)

        return {
            "status": "ok",
            "inference_mode": inference_mode,
            "is_demo_output": is_demo,
            "certainty_status": certainty,
            "assessed": assessed,
            "pest_key": pest_key,
            "pest_name": pest["names"].get(lang, pest["names"]["en"]),
            "confidence_score": round(confidence, 4),
            "affected_crops": pest["affected_crops"],
            "visible_symptoms": pest["symptoms"].get(lang, pest["symptoms"]["en"]),
            "potential_damage": pest["damage_summary"].get(lang, pest["damage_summary"]["en"]),
            "prevention_methods": pest["prevention"].get(lang, pest["prevention"]["en"]),
            "ipm_recommendations": pest["ipm_steps"].get(lang, pest["ipm_steps"]["en"]),
            "source_reference": pest["source_reference"],
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }


inference_service = CropGuardInferenceService()
