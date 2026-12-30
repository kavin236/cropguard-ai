/*
 * CropGuard AI — Optional ESP32 Environmental & Soil Sensor Firmware
 * Team Neural Nexus | Smart India Hackathon Problem Statement 26131
 *
 * Hardware:
 *  - ESP32 DevKit v1
 *  - DHT22 (Temperature & Humidity) on GPIO 4
 *  - Capacitive Soil Moisture Sensor on GPIO 34 (ADC1)
 *  - Rain / Tipping Bucket or Water Drop Sensor on GPIO 35
 *  - MQ-135 / PM2.5 Particulate/Smoke analog sensor (optional) on GPIO 32
 *
 * Setup:
 *  1. Register a Field in CropGuard AI Dashboard -> Field Monitoring -> IoT Device Setup
 *  2. Copy the generated Field ID and Device API Key into the constants below.
 *  3. Configure your Wi-Fi SSID/Password and CropGuard API endpoint URL.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

// ---- CONFIGURATION ----
const char* WIFI_SSID = "YOUR_FARM_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_FARM_WIFI_PASSWORD";

const char* CROPGUARD_ENDPOINT = "http://YOUR_SERVER_IP:8000/api/v1/iot/readings";
const int FIELD_ID = 1;
const char* DEVICE_API_KEY = "PASTE_FIELD_IOT_KEY_HERE";

#define DHTPIN 4
#define DHTTYPE DHT22
#define SOIL_PIN 34
#define RAIN_PIN 35
#define SMOKE_PIN 32

DHT dht(DHTPIN, DHTTYPE);

// Calibration constants for capacitive soil sensor
const int SOIL_DRY_ADC = 3100;
const int SOIL_WET_ADC = 1350;

const unsigned long SYNC_INTERVAL_MS = 300000; // 5 minutes
unsigned long lastSync = 0;

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(SOIL_PIN, INPUT);
  pinMode(RAIN_PIN, INPUT);
  pinMode(SMOKE_PIN, INPUT);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  int retries = 0;
  while (WiFi.status() != WL_CONNECTED && retries < 30) {
    delay(500);
    Serial.print(".");
    retries++;
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? "\nWiFi connected!" : "\nWiFi connection failed.");
}

float readSoilMoisturePct() {
  int raw = analogRead(SOIL_PIN);
  float pct = map(raw, SOIL_DRY_ADC, SOIL_WET_ADC, 0, 100);
  return constrain(pct, 0.0f, 100.0f);
}

void loop() {
  if (millis() - lastSync >= SYNC_INTERVAL_MS || lastSync == 0) {
    lastSync = millis();

    float tempC = dht.readTemperature();
    float humPct = dht.readHumidity();
    float soilPct = readSoilMoisturePct();
    int rainRaw = analogRead(RAIN_PIN);
    float rainfallMm = (rainRaw < 2000) ? 4.5f : 0.0f;
    int smokeRaw = analogRead(SMOKE_PIN);
    float pm25Est = map(smokeRaw, 0, 4095, 10, 250);

    if (isnan(tempC) || isnan(humPct)) {
      Serial.println("DHT22 read failed; skipping upload.");
      return;
    }

    if (WiFi.status() == WL_CONNECTED) {
      HTTPClient http;
      http.begin(CROPGUARD_ENDPOINT);
      http.addHeader("Content-Type", "application/json");
      http.addHeader("X-Device-Key", DEVICE_API_KEY);

      String payload = "{";
      payload += "\"field_id\":" + String(FIELD_ID) + ",";
      payload += "\"temperature_c\":" + String(tempC, 2) + ",";
      payload += "\"humidity_pct\":" + String(humPct, 2) + ",";
      payload += "\"soil_moisture_pct\":" + String(soilPct, 2) + ",";
      payload += "\"rainfall_mm\":" + String(rainfallMm, 2) + ",";
      payload += "\"pm25_ugm3\":" + String(pm25Est, 1) + ",";
      payload += "\"smoke_observed\":" + String(pm25Est > 120.0 ? "true" : "false");
      payload += "}";

      int httpCode = http.POST(payload);
      Serial.printf("CropGuard sync HTTP %d: %s\n", httpCode, http.getString().c_str());
      http.end();
    }
  }
  delay(1000);
}
