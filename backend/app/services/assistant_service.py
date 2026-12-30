from typing import Any, Optional
import httpx

from app.config import settings
from app.data.agricultural_catalog import DISEASES_DATA, PESTS_DATA


DISCLAIMERS = {
    "en": "Note: I am CropGuard AI Assistant (an automated agricultural decision-support tool, not a certified agronomist). For severe outbreaks or chemical dosing decisions, please consult your nearest Krishi Vigyan Kendra (KVK) or state agriculture officer.",
    "ta": "குறிப்பு: நான் CropGuard AI உதவியாளர் (சான்றளிக்கப்பட்ட வேளாண் நிபுணர் அல்ல). தீவிர நோய் பாதிப்பு அல்லது மருந்து அளவுகளுக்கு அருகிலுள்ள KVK வேளாண் அலுவலரை அணுகவும்.",
    "ml": "കുറിപ്പ്: ഞാൻ CropGuard AI അസിസ്റ്റന്റ് ആണ് (അംഗീകൃത കാർഷിക വിദഗ്ധനല്ല). ഗുരുതരമായ രോഗങ്ങൾക്ക് അടുത്തുള്ള KVK അല്ലെങ്കിൽ കൃഷി ഓഫീസറെ സമീപിക്കുക.",
    "te": "గమనిక: నేను CropGuard AI అసిస్టెంట్‌ను (ధృవీకరించబడిన వ్యవసాయ నిపుణుడిని కాదు). తీవ్రమైన పంట సమస్యలకు సమీప KVK లేదా వ్యవసాయ అధికారిని సంప్రదించండి.",
    "hi": "नोट: मैं CropGuard AI सहायक हूँ (प्रमाणित कृषि विशेषज्ञ नहीं)। गंभीर फसल समस्या या दवा की मात्रा के लिए कृपया अपने नजदीकी KVK या कृषि अधिकारी से संपर्क करें।",
}


async def generate_assistant_reply(
    user_message: str,
    language: str = "en",
    diagnosis_context: Optional[dict[str, Any]] = None,
    field_context: Optional[dict[str, Any]] = None,
) -> tuple[str, str]:
    """
    Generate multilingual agronomy assistant response.
    Uses OpenAI API when OPENAI_API_KEY is configured on server; otherwise uses verified local 5-language agronomy engine.
    Returns (reply_text, provider_name).
    """
    lang = language if language in ("en", "ta", "ml", "te", "hi") else "en"
    disclaimer = DISCLAIMERS[lang]

    if settings.OPENAI_API_KEY:
        try:
            lang_names = {"en": "English", "ta": "Tamil", "ml": "Malayalam", "te": "Telugu", "hi": "Hindi"}
            sys_prompt = (
                f"You are CropGuard AI Assistant helping Indian farmers in {lang_names[lang]}. "
                "Respond clearly in that single language without mixing languages unnecessarily. "
                "Prioritize Integrated Pest Management, cultural practices, and soil/weather awareness. "
                "Do NOT prescribe chemical pesticide product quantities. Always recommend consulting local KVK/agronomy experts for serious issues."
            )
            ctx = ""
            if diagnosis_context:
                ctx += f"\nLinked Diagnosis: {diagnosis_context}"
            if field_context:
                ctx += f"\nLinked Field: {field_context}"

            async with httpx.AsyncClient(timeout=18.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": settings.OPENAI_MODEL,
                        "messages": [
                            {"role": "system", "content": sys_prompt + ctx},
                            {"role": "user", "content": user_message},
                        ],
                        "temperature": 0.4,
                    },
                )
                if r.status_code == 200:
                    text = r.json()["choices"][0]["message"]["content"].strip()
                    return f"{text}\n\n{disclaimer}", "llm_api"
        except Exception:
            pass

    # Verified local multilingual agronomy response engine
    q = user_message.lower()
    sections: list[str] = []

    if diagnosis_context:
        lbl = diagnosis_context.get("predicted_label", "")
        conf = round(float(diagnosis_context.get("confidence_score", 0)) * 100, 1)
        recs = diagnosis_context.get("recommendations", [])
        intro = {
            "en": f"Regarding your diagnosis report ({lbl}, {conf}% confidence):",
            "ta": f"உங்கள் நோய் அறிக்கை ({lbl}, {conf}% நம்பகத்தன்மை) தொடர்பாக:",
            "ml": f"നിങ്ങളുടെ രോഗനിർണ്ണയ റിപ്പോർട്ട് ({lbl}, {conf}% വിശ്വാസ്യത) സംബന്ധിച്ച്:",
            "te": f"మీ నిర్ధారణ నివేదిక ({lbl}, {conf}% విశ్వసనీయత) ప్రకారం:",
            "hi": f"आपकी फसल जांच रिपोर्ट ({lbl}, {conf}% विश्वास) के संदर्भ में:",
        }[lang]
        sections.append(intro)
        if recs:
            sections.append("\n".join(f"• {step}" for step in recs[:3]))

    if field_context:
        fname = field_context.get("name", "")
        crop = field_context.get("crop_type", "")
        stage = field_context.get("growth_stage", "")
        ftxt = {
            "en": f"Field context ({fname} — {crop}, stage: {stage}): keep regular scouting logs and watch humidity spikes.",
            "ta": f"வயல் விவரம் ({fname} — {crop}, நிலை: {stage}): ஈரப்பத உயர்வைக் கண்காணித்து தொடர்ந்து ஆய்வு செய்யவும்.",
            "ml": f"കൃഷിയിടം ({fname} — {crop}, ഘട്ടം: {stage}): ഈർപ്പം കൂടുമ്പോൾ പതിവായി പരിശോധിക്കുക.",
            "te": f"పొలం వివరాలు ({fname} — {crop}, దశ: {stage}): తేమ పెరిగినప్పుడు తరచుగా పరిశీలించండి.",
            "hi": f"खेत संदर्भ ({fname} — {crop}, अवस्था: {stage}): नमी बढ़ने पर नियमित निरीक्षण रखें।",
        }[lang]
        sections.append(ftxt)

    # Match disease keywords
    matched_disease = None
    for d in DISEASES_DATA:
        dk = d["disease_key"]
        if any(tok in q for tok in dk.split("_")) or any(
            kw in q for kw in (d["names"]["en"].lower(), d["names"].get(lang, "").lower()) if kw
        ):
            matched_disease = d
            break

    # Match pest keywords
    matched_pest = None
    for p in PESTS_DATA:
        pk = p["pest_key"]
        if any(tok in q for tok in pk.split("_")) or any(
            kw in q for kw in (p["names"]["en"].lower(), p["names"].get(lang, "").lower()) if kw
        ):
            matched_pest = p
            break

    if matched_disease and not diagnosis_context:
        dname = matched_disease["names"].get(lang, matched_disease["names"]["en"])
        desc = matched_disease["descriptions"].get(lang, matched_disease["descriptions"]["en"])
        steps = matched_disease["next_steps"].get(lang, matched_disease["next_steps"]["en"])
        prev = matched_disease["prevention"].get(lang, matched_disease["prevention"]["en"])
        sections.append(f"**{dname}**\n{desc}")
        sections.append("\n".join(f"• {s}" for s in steps[:3]))
        sections.append("\n".join(f"✓ {p}" for p in prev[:2]))
    elif matched_pest:
        pname = matched_pest["names"].get(lang, matched_pest["names"]["en"])
        dmg = matched_pest["damage_summary"].get(lang, matched_pest["damage_summary"]["en"])
        ipm = matched_pest["ipm_steps"].get(lang, matched_pest["ipm_steps"]["en"])
        sections.append(f"**{pname}**\n{dmg}")
        sections.append("\n".join(f"• {s}" for s in ipm[:3]))
    elif not sections:
        # Topic matching (soil, weather, yellow, spots, water, etc.)
        general_guides = {
            "en": (
                "Here is practical early-protection guidance:\n"
                "• Inspect both upper and lower leaf surfaces twice a week in morning daylight.\n"
                "• If you notice yellowing, spots, curling, or holes, capture a clear close-up photo in the AI Crop Diagnosis or Pest Detection tool.\n"
                "• Maintain clean field drainage and avoid over-applying nitrogen fertilizer when humidity is above 80%.\n"
                "• Always prioritize Integrated Pest Management (sticky traps, pheromone traps, neem/biocontrol) before considering sprays."
            ),
            "ta": (
                "முன்னெச்சரிக்கை பயிர் பாதுகாப்பு வழிகாட்டுதல்:\n"
                "• வாரம் இருமுறை காலை வெளிச்சத்தில் இலைகளின் மேல் மற்றும் கீழ் பகுதிகளைப் பரிசோதிக்கவும்.\n"
                "• மஞ்சள் நிறம், புள்ளிகள், சுருளல் அல்லது துளைகள் தெரிந்தால் CropGuard AI-ல் தெளிவான புகைப்படம் எடுத்து ஆய்வு செய்யவும்.\n"
                "• ஈரப்பதம் 80% தாண்டும் போது வடிகாலை சீராக வைத்து அதிக யூரியா இடுவதைத் தவிர்க்கவும்.\n"
                "• மருந்து தெளிக்கும் முன் ஒட்டும் பொறிகள், இனக்கவர்ச்சிப் பொறிகள் போன்ற IPM முறைகளுக்கு முன்னுரிமை அளிக்கவும்."
            ),
            "ml": (
                "പ്രാഥമിക വിള സംരക്ഷണ നിർദ്ദേശങ്ങൾ:\n"
                "• ആഴ്ചയിൽ രണ്ടുതവണ രാവിലെ ഇലകളുടെ മുകൾഭാഗവും അടിഭാഗവും പരിശോധിക്കുക.\n"
                "• മഞ്ഞളിപ്പ്, പാടുകൾ, ചുരുളൽ എന്നിവ കണ്ടാൽ CropGuard AI-ൽ വ്യക്തമായ ചിത്രം അപ്‌ലോഡ് ചെയ്യുക.\n"
                "• ഈർപ്പം 80%-ന് മുകളിലാകുമ്പോൾ നീർവാർച്ച ഉറപ്പാക്കുകയും അമിത നൈട്രജൻ വളം ഒഴിവാക്കുകയും ചെയ്യുക.\n"
                "• ജൈവ-സാംസ്കാരിക IPM രീതികൾക്ക് പ്രഥമ പരിഗണന നൽകുക."
            ),
            "te": (
                "ముందస్తు పంట రక్షణ సూచనలు:\n"
                "• వారానికి రెండుసార్లు ఉదయం వెలుతురులో ఆకుల పై మరియు కింది భాగాలను పరిశీలించండి.\n"
                "• పసుపు రంగు, మచ్చలు, ఆకు ముడత లేదా రంధ్రాలు కనిపిస్తే CropGuard AIలో స్పష్టమైన ఫోటో అప్‌లోడ్ చేయండి.\n"
                "• తేమ 80% దాటినప్పుడు నీటి పారుదల సరిచేసి అధిక నత్రజని ఎరువులను నివారించండి.\n"
                "• పురుగుమందుల ముందు సమగ్ర సస్యరక్షణ (IPM) పద్ధతులను పాటించండి."
            ),
            "hi": (
                "प्रारंभिक फसल सुरक्षा मार्गदर्शन:\n"
                "• सप्ताह में दो बार सुबह दिन के उजाले में पत्तियों की ऊपरी और निचली सतह की जांच करें।\n"
                "• पीलापन, धब्बे, मुड़ना या छेद दिखने पर CropGuard AI फसल जांच या कीट पहचान में साफ फोटो अपलोड करें।\n"
                "• नमी 80% से अधिक होने पर जल निकासी सुधारें और अतिरिक्त यूरिया देने से बचें।\n"
                "• किसी भी छिड़काव से पहले समेकित कीट प्रबंधन (IPM) को प्राथमिकता दें।"
            ),
        }
        sections.append(general_guides[lang])

    sections.append(disclaimer)
    return "\n\n".join(sections), "local_knowledge"
