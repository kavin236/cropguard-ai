from typing import Any, Optional
import httpx
from app.config import settings

# Curated Indian agricultural district coordinates fallback for fast geocoding
INDIAN_DISTRICT_COORDS: dict[str, tuple[float, float]] = {
    "coimbatore": (11.0168, 76.9558),
    "thanjavur": (10.7870, 79.1378),
    "madurai": (9.9252, 78.1198),
    "salem": (11.6643, 78.1460),
    "erode": (11.3410, 77.7172),
    "palakkad": (10.7867, 76.6548),
    "thrissur": (10.5276, 76.2144),
    "wayanad": (11.6854, 76.1320),
    "guntur": (16.3067, 80.4365),
    "vijayawada": (16.5062, 80.6480),
    "warangal": (17.9689, 79.5941),
    "ludhiana": (30.9010, 75.8573),
    "indore": (22.7196, 75.8577),
    "nashik": (19.9975, 73.7898),
    "pune": (18.5204, 73.8567),
    "patna": (25.5941, 85.1376),
    "lucknow": (26.8467, 80.9462),
    "bengaluru": (12.9716, 77.5946),
}


async def geocode_location(location_query: str) -> tuple[float, float, str]:
    """Resolve an Indian town/district name to (lat, lon, resolved_label)."""
    clean = (location_query or "").strip().lower()
    for key, coords in INDIAN_DISTRICT_COORDS.items():
        if key in clean:
            return coords[0], coords[1], key.title()

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": location_query, "count": 1, "language": "en", "format": "json"},
            )
            if resp.status_code == 200:
                results = resp.json().get("results") or []
                if results:
                    r = results[0]
                    label = f"{r.get('name', location_query)}, {r.get('admin1', '')}".strip(", ")
                    return float(r["latitude"]), float(r["longitude"]), label
    except Exception:
        pass
    # Safe fallback to Coimbatore center if offline
    return 11.0168, 76.9558, location_query or "Coimbatore, Tamil Nadu"


async def fetch_live_weather(
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    location_name: str = "Coimbatore",
) -> dict[str, Any]:
    """
    Fetch real weather forecast and current conditions from Open-Meteo (or OpenWeatherMap if configured).
    Returns explicit status so fabricated readings are never shown if offline.
    """
    resolved_label = location_name
    if latitude is None or longitude is None:
        latitude, longitude, resolved_label = await geocode_location(location_name)

    if settings.OPENWEATHER_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                r = await client.get(
                    "https://api.openweathermap.org/data/2.5/weather",
                    params={
                        "lat": latitude,
                        "lon": longitude,
                        "appid": settings.OPENWEATHER_API_KEY,
                        "units": "metric",
                    },
                )
                if r.status_code == 200:
                    data = r.json()
                    rain_mm = float(data.get("rain", {}).get("1h", 0.0))
                    return {
                        "available": True,
                        "provider": "OpenWeatherMap",
                        "location": resolved_label,
                        "latitude": latitude,
                        "longitude": longitude,
                        "temperature_c": float(data["main"]["temp"]),
                        "humidity_pct": float(data["main"]["humidity"]),
                        "rainfall_mm": rain_mm,
                        "wind_kmh": round(float(data.get("wind", {}).get("speed", 0.0)) * 3.6, 1),
                        "condition": data["weather"][0]["description"].title() if data.get("weather") else "Clear",
                        "hourly_trend": [],
                    }
        except Exception:
            pass

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": latitude,
                    "longitude": longitude,
                    "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
                    "hourly": "temperature_2m,relative_humidity_2m,precipitation_probability",
                    "forecast_days": 2,
                    "timezone": "Asia/Kolkata",
                },
            )
            if resp.status_code == 200:
                payload = resp.json()
                cur = payload.get("current", {})
                hourly = payload.get("hourly", {})
                times = hourly.get("time", [])[:12]
                temps = hourly.get("temperature_2m", [])[:12]
                hums = hourly.get("relative_humidity_2m", [])[:12]
                rain_probs = hourly.get("precipitation_probability", [])[:12]
                trend = [
                    {
                        "time": t.split("T")[-1],
                        "temperature_c": temps[i] if i < len(temps) else None,
                        "humidity_pct": hums[i] if i < len(hums) else None,
                        "rain_prob_pct": rain_probs[i] if i < len(rain_probs) else None,
                    }
                    for i, t in enumerate(times)
                ]
                return {
                    "available": True,
                    "provider": "Open-Meteo Live API",
                    "location": resolved_label,
                    "latitude": latitude,
                    "longitude": longitude,
                    "temperature_c": cur.get("temperature_2m"),
                    "humidity_pct": cur.get("relative_humidity_2m"),
                    "rainfall_mm": cur.get("precipitation", 0.0),
                    "wind_kmh": cur.get("wind_speed_10m", 0.0),
                    "condition": "Live Meteorological Reading",
                    "hourly_trend": trend,
                }
    except Exception as exc:
        return {
            "available": False,
            "provider": "Offline / Unavailable",
            "location": resolved_label,
            "latitude": latitude,
            "longitude": longitude,
            "error": str(exc),
            "note": "Weather API unreachable. Use manual field observation entry below.",
            "hourly_trend": [],
        }

    return {
        "available": False,
        "provider": "Unavailable",
        "location": resolved_label,
        "latitude": latitude,
        "longitude": longitude,
        "note": "Weather data unavailable. Use manual field entry.",
        "hourly_trend": [],
    }
