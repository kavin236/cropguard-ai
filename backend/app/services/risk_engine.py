from datetime import datetime, timedelta, timezone
from typing import Any


def compute_field_risk(
    crop_type: str,
    temperature_c: float,
    humidity_pct: float,
    rainfall_mm: float,
    pm25_ugm3: float | None,
    smoke_observed: bool,
    observed_symptoms: list[str],
    recent_disease_count: int = 0,
    soil_condition: str = "Moist",
    language: str = "en",
) -> dict[str, Any]:
    """
    AI-assisted deterministic crop risk scoring engine.
    Clearly labels output as Estimated Environmental & Symptom Risk (separate from confirmed disease detection).
    """
    score = 10.0
    factors: list[dict[str, Any]] = []

    # 1. Humidity factor (major fungal/bacterial driver)
    if humidity_pct >= 85:
        score += 28
        factors.append({"key": "high_humidity", "impact": 28, "detail": f"Very high humidity ({humidity_pct:.0f}%)"})
    elif humidity_pct >= 75:
        score += 18
        factors.append({"key": "elevated_humidity", "impact": 18, "detail": f"Elevated humidity ({humidity_pct:.0f}%)"})
    elif humidity_pct < 30:
        score += 8
        factors.append({"key": "dry_stress", "impact": 8, "detail": f"Very dry air ({humidity_pct:.0f}%)"})

    # 2. Temperature extremes / blight window
    if temperature_c > 37 or temperature_c < 11:
        score += 18
        factors.append({"key": "thermal_stress", "impact": 18, "detail": f"Thermal stress temperature ({temperature_c:.1f}°C)"})
    elif 18 <= temperature_c <= 28 and humidity_pct >= 75:
        score += 12
        factors.append({"key": "blight_window", "impact": 12, "detail": f"Ideal fungal sporulation temp ({temperature_c:.1f}°C)"})

    # 3. Rainfall & splash / waterlogging risk
    if rainfall_mm >= 25:
        score += 18
        factors.append({"key": "heavy_rain", "impact": 18, "detail": f"Heavy rainfall ({rainfall_mm:.1f} mm) — splash & waterlogging risk"})
    elif rainfall_mm >= 5:
        score += 9
        factors.append({"key": "moderate_rain", "impact": 9, "detail": f"Recent rainfall ({rainfall_mm:.1f} mm)"})

    # 4. Smoke / particulate observations (crop stress & photosynthetic blockage)
    if smoke_observed or (pm25_ugm3 is not None and pm25_ugm3 >= 120):
        score += 14
        pm_txt = f" (PM2.5: {pm25_ugm3:.0f} µg/m³)" if pm25_ugm3 is not None else ""
        factors.append({"key": "smoke_particulate", "impact": 14, "detail": f"Smoke / high particulate stress observed{pm_txt}"})

    # 5. Soil condition
    if soil_condition.lower() in ("waterlogged", "flooded"):
        score += 14
        factors.append({"key": "waterlogged_soil", "impact": 14, "detail": "Waterlogged soil reduces root oxygen"})
    elif soil_condition.lower() in ("dry", "cracked"):
        score += 10
        factors.append({"key": "dry_soil", "impact": 10, "detail": "Dry soil increases wilt susceptibility"})

    # 6. Observed symptoms
    if observed_symptoms:
        sym_pts = min(24, len(observed_symptoms) * 7)
        score += sym_pts
        factors.append({"key": "field_symptoms", "impact": sym_pts, "detail": f"{len(observed_symptoms)} active field symptom(s) reported"})

    # 7. Historical disease pressure
    if recent_disease_count > 0:
        hist_pts = min(16, recent_disease_count * 6)
        score += hist_pts
        factors.append({"key": "historical_disease", "impact": hist_pts, "detail": f"{recent_disease_count} recent disease record(s) in field history"})

    score = min(100.0, max(0.0, round(score, 1)))

    if score >= 80:
        level, reinspect_days = "Critical Risk", 1
    elif score >= 62:
        level, reinspect_days = "High Risk", 2
    elif score >= 42:
        level, reinspect_days = "Moderate Risk", 4
    elif score >= 24:
        level, reinspect_days = "Low Risk", 7
    else:
        level, reinspect_days = "Normal", 10

    reinspection_date = (datetime.now(timezone.utc) + timedelta(days=reinspect_days)).strftime("%Y-%m-%d")

    explanations = {
        "en": f"Estimated {level} ({score:.0f}/100) for {crop_type.title()} based on weather, environmental stress, symptoms, and prior history. Note: This is an environmental risk estimate, separate from an image-confirmed disease diagnosis.",
        "ta": f"வானிலை, சுற்றுச்சூழல் அழுத்தம், அறிகுறிகள் மற்றும் முந்தைய பதிவுகளின் அடிப்படையில் {crop_type} பயிருக்கு மதிப்பிடப்பட்ட நிலை: {level} ({score:.0f}/100). குறிப்பு: இது மதிப்பிடப்பட்ட அபாயம் மட்டுமே; உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல.",
        "ml": f"കാലാവസ്ഥ, പരിസ്ഥിതി സമ്മർദ്ദം, ലക്ഷണങ്ങൾ, മുൻകാല ചരിത്രം എന്നിവ അടിസ്ഥാനമാക്കി {crop_type} വിളയുടെ അപകടസാധ്യത: {level} ({score:.0f}/100). ഇത് കണക്കാക്കിയ അപകടസാധ്യത മാത്രമാണ്.",
        "te": f"వాతావరణం, పర్యావరణ ఒత్తిడి, లక్షణాలు మరియు గత చరిత్ర ఆధారంగా {crop_type} పంటకు అంచనా వేసిన ప్రమాద స్థాయి: {level} ({score:.0f}/100). గమనిక: ఇది అంచనా మాత్రమే, నిర్ధారించిన వ్యాధి కాదు.",
        "hi": f"मौसम, पर्यावरणीय तनाव, लक्षण और पिछले रिकॉर्ड के आधार पर {crop_type} के लिए अनुमानित जोखिम: {level} ({score:.0f}/100)। नोट: यह पर्यावरणीय जोखिम अनुमान है, छवि-आधारित रोग पुष्टि से अलग।",
    }

    actions_map = {
        "en": [
            "Conduct physical W-pattern leaf inspection focusing on lower and edge-row foliage.",
            "Upload crisp leaf photos to CropGuard AI Crop Diagnosis if spots or curling appear.",
            "Clear standing water / improve airflow if humidity exceeds 80%.",
            "Consult local KVK / agricultural officer before chemical interventions.",
        ],
        "ta": [
            "கீழ் இலைகள் மற்றும் வரப்பு ஓர வரிசைகளில் W-வடிவ வயல் ஆய்வு செய்யவும்.",
            "புள்ளிகள் அல்லது சுருளல் தெரிந்தால் CropGuard AI-ல் தெளிவான புகைப்படம் பதிவேற்றி ஆய்வு செய்யவும்.",
            "ஈரப்பதம் 80% தாண்டினால் வடிகால் மற்றும் காற்றோட்டத்தை மேம்படுத்தவும்.",
            "இரசாயன நடவடிக்கைகளுக்கு முன் KVK வேளாண் அலுவலரை அணுகவும்.",
        ],
        "ml": [
            "താഴത്തെ ഇലകളിൽ നേരിട്ട് പരിശോധന നടത്തുക.",
            "പാടുകളോ ചുരുളലോ കണ്ടാൽ CropGuard AI-ൽ വ്യക്തമായ ചിത്രം അപ്‌ലോഡ് ചെയ്യുക.",
            "ഈർപ്പം 80% കവിയുമ്പോൾ നീർവാർച്ച ഉറപ്പാക്കുക.",
            "കൃഷി ഓഫീസറുമായി ആലോചിച്ച് മാത്രം നടപടികൾ സ്വീകരിക്കുക.",
        ],
        "te": [
            "కింది ఆకులు మరియు పొలం అంచు వరుసలలో ప్రత్యక్ష తనిఖీ చేయండి.",
            "మచ్చలు లేదా ఆకు ముడత కనిపిస్తే CropGuard AIలో స్పష్టమైన ఫోటో అప్‌లోడ్ చేయండి.",
            "తేమ 80% దాటితే నీటి పారుదల మెరుగుపరచండి.",
            "రసాయన చర్యలకు ముందు KVK అధికారిని సంప్రదించండి.",
        ],
        "hi": [
            "निचली पत्तियों और मेड़ के किनारे वाले पौधों का प्रत्यक्ष निरीक्षण करें।",
            "धब्बे या मुड़ना दिखने पर CropGuard AI फसल रोग जांच में साफ फोटो अपलोड करें।",
            "नमी 80% से अधिक होने पर जल निकासी व हवा प्रवाह सुधारें।",
            "रासायनिक उपयोग से पहले स्थानीय KVK कृषि अधिकारी से सलाह लें।",
        ],
    }

    lang = language if language in explanations else "en"
    return {
        "risk_level": level,
        "risk_score": score,
        "is_estimated_risk": True,
        "contributing_factors": factors,
        "explanation": explanations[lang],
        "preventive_actions": actions_map[lang],
        "reinspection_days": reinspect_days,
        "suggested_reinspection_date": reinspection_date,
    }
