import io
import json
import os
import tempfile

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

# Use an isolated temporary database for automated test runs
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["ENVIRONMENT"] = "development"

from app.main import app  # noqa: E402


def _make_leaf_image_bytes(mode: str = "healthy", size=(320, 320)) -> bytes:
    """Create crisp synthetic leaf test images with genuine botanical HSV colors and leaf vein texture."""
    img = np.zeros((size[1], size[0], 3), dtype=np.uint8)
    # Soft soil-toned background
    img[:, :] = (65, 82, 95)

    # Leaf contour
    center = (size[0] // 2, size[1] // 2)
    cv2.ellipse(img, center, (size[0] // 3, size[1] // 2 - 20), 15, 0, 360, (42, 148, 52), -1)

    # Draw crisp leaf veins so Laplacian blur variance is high
    cv2.line(img, (center[0], 25), (center[0], size[1] - 25), (28, 115, 36), 3)
    for offset in (-60, -20, 20, 60):
        cv2.line(img, (center[0], center[1] + offset), (center[0] - 65, center[1] + offset - 28), (28, 115, 36), 2)
        cv2.line(img, (center[0], center[1] + offset), (center[0] + 65, center[1] + offset - 28), (28, 115, 36), 2)

    if mode == "blight":
        # Add distinct brown necrotic spots with yellow halos
        for pt in [(center[0] - 25, center[1] - 30), (center[0] + 30, center[1] + 20), (center[0] - 10, center[1] + 55)]:
            cv2.circle(img, pt, 24, (35, 195, 210), -1)  # yellow halo (BGR)
            cv2.circle(img, pt, 15, (28, 52, 98), -1)    # brown lesion (BGR)
    elif mode == "powdery":
        for pt in [(center[0] - 20, center[1] - 15), (center[0] + 24, center[1] + 15)]:
            cv2.circle(img, pt, 34, (235, 238, 242), -1)

    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _make_poor_image_bytes() -> bytes:
    """Create an intentionally tiny dark blank image that fails quality checks."""
    img = Image.new("RGB", (60, 60), color=(5, 5, 5))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _register_and_login(client: TestClient, email: str, password: str = "StrongPass123!", lang: str = "en"):
    r = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Kisan Test Farmer",
            "email": email,
            "phone": "+919999988888",
            "password": password,
            "preferred_language": lang,
            "state": "Tamil Nadu",
            "district": "Coimbatore",
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_health_and_public_stats(client: TestClient):
    h = client.get("/api/v1/health")
    assert h.status_code == 200
    assert h.json()["status"] == "healthy"

    s = client.get("/api/v1/public/stats")
    assert s.status_code == 200
    data = s.json()
    assert data["real_database_counts"]["supported_languages"] == 5
    assert data["sample_pilot_targets"]["is_illustrative"] is True


def test_auth_rbac_and_password_reset(client: TestClient):
    farmer_data = _register_and_login(client, "farmer_a@example.com", lang="ta")
    farmer_headers = {"Authorization": f"Bearer {farmer_data['access_token']}"}
    assert farmer_data["user"]["role"] == "farmer"
    assert farmer_data["user"]["preferred_language"] == "ta"

    # Farmer must be blocked from Admin APIs (403)
    adm_block = client.get("/api/v1/admin/overview", headers=farmer_headers)
    assert adm_block.status_code == 403

    # Seeded Admin can access Admin APIs
    adm_login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@cropguard.ai", "password": "Admin@2026"},
    )
    assert adm_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}
    adm_ok = client.get("/api/v1/admin/overview", headers=admin_headers)
    assert adm_ok.status_code == 200
    assert "model_status" in adm_ok.json()

    # Forgot & Reset password flow
    forgot = client.post("/api/v1/auth/forgot-password", json={"email": "farmer_a@example.com"})
    assert forgot.status_code == 200
    dev_token = forgot.json().get("dev_reset_token")
    assert dev_token
    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": dev_token, "new_password": "NewStrongPass456!"},
    )
    assert reset.status_code == 200
    relogin = client.post(
        "/api/v1/auth/login",
        json={"email": "farmer_a@example.com", "password": "NewStrongPass456!"},
    )
    assert relogin.status_code == 200


def test_farms_iot_diagnosis_pdf_all_5_languages_and_isolation(client: TestClient):
    fa = _register_and_login(client, "owner1@example.com")
    fb = _register_and_login(client, "owner2@example.com")
    ha = {"Authorization": f"Bearer {fa['access_token']}"}
    hb = {"Authorization": f"Bearer {fb['access_token']}"}

    # Create Farm & Field for Owner 1
    farm_r = client.post(
        "/api/v1/farms",
        headers=ha,
        json={
            "name": "Thanjavur Paddy Farm",
            "location_name": "Thanjavur, Tamil Nadu",
            "state": "Tamil Nadu",
            "district": "Thanjavur",
            "total_area_acres": 3.5,
            "soil_type": "Alluvial",
        },
    )
    assert farm_r.status_code == 201
    farm_id = farm_r.json()["id"]

    fld_r = client.post(
        "/api/v1/farms/fields",
        headers=ha,
        json={
            "farm_id": farm_id,
            "name": "Plot 1",
            "crop_type": "tomato",
            "cultivation_date": "2026-11-01",
            "growth_stage": "Flowering",
            "area_acres": 1.5,
            "soil_condition": "Moist",
        },
    )
    assert fld_r.status_code == 201
    field_id = fld_r.json()["id"]

    # Provision IoT key and push reading
    iot_k = client.post(f"/api/v1/farms/fields/{field_id}/iot-key", headers=ha)
    assert iot_k.status_code == 200
    dev_key = iot_k.json()["device_api_key"]

    iot_push = client.post(
        "/api/v1/iot/readings",
        headers={"X-Device-Key": dev_key},
        json={
            "field_id": field_id,
            "temperature_c": 29.4,
            "humidity_pct": 84.0,
            "soil_moisture_pct": 58.2,
            "rainfall_mm": 6.5,
            "pm25_ugm3": 42.0,
            "smoke_observed": False,
        },
    )
    assert iot_push.status_code == 200

    # Poor image check must request clearer image
    poor_r = client.post(
        "/api/v1/diagnosis/analyze",
        headers=ha,
        data={"crop_type": "tomato", "language": "en"},
        files=[("images", ("tiny.png", _make_poor_image_bytes(), "image/png"))],
    )
    assert poor_r.status_code == 200
    assert poor_r.json()["status"] == "poor_image"

    # Multi-image Diagnosis with blight leaf
    blight_bytes = _make_leaf_image_bytes("blight")
    healthy_bytes = _make_leaf_image_bytes("healthy")
    diag_r = client.post(
        "/api/v1/diagnosis/analyze",
        headers=ha,
        data={
            "crop_type": "tomato",
            "field_id": str(field_id),
            "temperature_c": "27",
            "humidity_pct": "82",
            "rainfall_mm": "8",
            "soil_condition": "Moist",
            "growth_stage": "Flowering",
            "symptoms_json": json.dumps(["brown_spots", "yellowing_leaves"]),
            "language": "en",
        },
        files=[
            ("images", ("leaf1.png", blight_bytes, "image/png")),
            ("images", ("leaf2.png", blight_bytes, "image/png")),
        ],
    )
    assert diag_r.status_code == 201, diag_r.text
    diag = diag_r.json()
    assert diag["status"] == "ok"
    assert diag["is_demo_output"] is True
    assert diag["inference_mode"] == "demo_mode"
    assert len(diag["images"]) == 2
    diag_id = diag["id"]

    # Isolation check: Owner 2 cannot view Owner 1's diagnosis or download PDF
    assert client.get(f"/api/v1/diagnosis/{diag_id}", headers=hb).status_code == 404
    assert client.get(f"/api/v1/diagnosis/{diag_id}/report", headers=hb).status_code == 404

    # PDF Generation across ALL 5 languages!
    for lang in ("en", "ta", "ml", "te", "hi"):
        pdf_r = client.get(f"/api/v1/diagnosis/{diag_id}/report?language={lang}", headers=ha)
        assert pdf_r.status_code == 200, f"PDF failed for {lang}: {pdf_r.text}"
        assert pdf_r.headers["content-type"] == "application/pdf"
        assert pdf_r.content.startswith(b"%PDF-")
        assert len(pdf_r.content) > 2000

    # Risk evaluation + Pest Detection + Assistant + Reminders + Impact
    risk_r = client.post(
        "/api/v1/risk/evaluate",
        headers=ha,
        json={"field_id": field_id, "observed_symptoms": ["brown_spots"], "language": "hi"},
    )
    assert risk_r.status_code == 201
    assert risk_r.json()["is_estimated_risk"] is True
    assert risk_r.json()["risk_level"] in ("Moderate Risk", "High Risk", "Critical Risk")

    pest_r = client.post(
        "/api/v1/pests/analyze",
        headers=ha,
        data={"crop_type": "tomato", "notes": "white insects", "language": "ta"},
        files={"image": ("pest.png", healthy_bytes, "image/png")},
    )
    assert pest_r.status_code == 201
    assert pest_r.json()["is_demo_output"] is True

    chat_r = client.post(
        "/api/v1/assistant/chat",
        headers=ha,
        json={"message": "What should I do for early blight?", "language": "ml", "context_diagnosis_id": diag_id},
    )
    assert chat_r.status_code == 200
    assert chat_r.json()["language"] == "ml"

    # Expert consultation request & Admin approval
    exp_req = client.post(f"/api/v1/diagnosis/{diag_id}/request-expert", headers=ha)
    assert exp_req.status_code == 200
    adm_login = client.post("/api/v1/auth/login", json={"email": "admin@cropguard.ai", "password": "Admin@2026"})
    adm_h = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}
    exp_res = client.post(
        f"/api/v1/admin/expert-reviews/{diag_id}/resolve",
        headers=adm_h,
        json={"expert_notes": "Confirmed lower-leaf blight symptoms. Prune safely and consult local KVK."},
    )
    assert exp_res.status_code == 200

    # Impact summary returns honest real counts
    imp = client.get("/api/v1/impact/summary", headers=ha)
    assert imp.status_code == 200
    assert imp.json()["recorded_metrics"]["total_scans"] >= 1
    assert imp.json()["illustrative_pilot_targets"]["is_target_benchmark"] is True

    # Offline sync & Crop Comparison
    sync_r = client.post(
        "/api/v1/monitoring/offline-sync",
        headers=ha,
        json={
            "observations": [
                {"field_id": field_id, "temperature_c": 26.5, "humidity_pct": 74.0, "rainfall_mm": 2.0, "notes": "Offline check"}
            ],
            "reminders": [{"field_id": field_id, "title": "Inspect Plot 1", "scheduled_for": "2027-01-10"}],
        },
    )
    assert sync_r.status_code == 200
    assert sync_r.json()["observations_synced"] == 1
    assert sync_r.json()["reminders_synced"] == 1

    # Second diagnosis & Compare endpoint
    diag_r2 = client.post(
        "/api/v1/diagnosis/analyze",
        headers=ha,
        data={"crop_type": "tomato", "field_id": str(field_id), "language": "en"},
        files=[("images", ("healthy.png", healthy_bytes, "image/png"))],
    )
    assert diag_r2.status_code == 201
    cmp_r = client.get(f"/api/v1/diagnosis/compare?ids={diag_id},{diag_r2.json()['id']}", headers=ha)
    assert cmp_r.status_code == 200
    assert len(cmp_r.json()) == 2

    # Knowledge, Community & Admin Translations/Broadcast
    for lang in ("en", "ta", "ml", "te", "hi"):
        kn = client.get(f"/api/v1/knowledge/articles?language={lang}")
        assert kn.status_code == 200
        assert len(kn.json()) >= 5

    post_r = client.post(
        "/api/v1/community/posts",
        headers=ha,
        json={"title": "Neem trap setup", "content": "Installed sticky traps around tomato plot.", "crop_type": "tomato"},
    )
    assert post_r.status_code == 201
    post_id = post_r.json()["id"]
    assert client.post(f"/api/v1/community/posts/{post_id}/flag", headers=hb).status_code == 200
    assert client.post(f"/api/v1/admin/community/{post_id}/moderate?approve=true", headers=adm_h).status_code == 200

    assert client.post(
        "/api/v1/admin/translations",
        headers=adm_h,
        json={"translation_key": "custom_test", "en": "Test", "ta": "சோதனை", "ml": "പരീക്ഷണം", "te": "పరీక్ష", "hi": "परीक्षण"},
    ).status_code == 200
    assert client.post(
        "/api/v1/admin/advisories/broadcast",
        headers=adm_h,
        json={"title": "Monsoon Watch", "message": "Check drainage channels before rain."},
    ).status_code == 200
    assert client.post(
        "/api/v1/contact",
        json={"name": "Ramesh", "email": "ramesh@example.com", "subject": "Feedback", "message": "Great platform!", "language": "en"},
    ).status_code == 200
