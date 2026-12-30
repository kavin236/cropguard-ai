export type LanguageCode = 'en' | 'ta' | 'ml' | 'te' | 'hi';

export interface UserProfile {
  state: string;
  district: string;
  village: string;
  primary_crops: string[];
  experience_years: number;
  land_unit: 'acres' | 'hectares';
  notification_email_enabled: boolean;
  notification_inapp_enabled: boolean;
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: 'farmer' | 'admin';
  is_active: boolean;
  preferred_language: LanguageCode;
  created_at?: string;
  profile: UserProfile;
}

export interface FieldItem {
  id: number;
  farm_id: number;
  name: string;
  crop_type: string;
  cultivation_date: string;
  growth_stage: string;
  area_acres: number;
  soil_condition: string;
  current_observations: string;
  iot_configured: boolean;
  iot_device_id?: string | null;
  last_iot_sync_at?: string | null;
}

export interface FarmItem {
  id: number;
  name: string;
  location_name: string;
  state: string;
  district: string;
  latitude?: number | null;
  longitude?: number | null;
  total_area_acres: number;
  soil_type: string;
  notes: string;
  fields: FieldItem[];
}

export interface UploadedImageInfo {
  id: number;
  url: string;
  original_filename: string;
  width: number;
  height: number;
  quality_score: number;
  quality_status: 'good' | 'fair' | 'poor';
  quality_issues: string[];
  visual_metrics: Record<string, number>;
}

export interface DiagnosisRecord {
  id: number;
  status?: string;
  field_id?: number | null;
  field_name?: string;
  crop_type: string;
  inference_mode: 'trained_model' | 'demo_mode';
  is_demo_output: boolean;
  predicted_label: string;
  disease_key: string;
  disease_category: string;
  confidence_score: number;
  certainty_status: 'confirmed' | 'uncertain' | 'poor_image';
  severity_level: string;
  symptoms_selected: string[];
  symptoms_detected: string[];
  field_conditions: Record<string, unknown>;
  contributing_conditions: string[];
  recommendations: string[];
  prevention_guidance: string[];
  monitoring_suggestions: string[];
  expert_review_requested: boolean;
  expert_review_status: 'none' | 'pending' | 'reviewed';
  expert_notes: string;
  images: UploadedImageInfo[];
  description?: string;
  source_reference?: string;
  latency_ms?: number;
  created_at: string;
}

export interface PestRecord {
  id: number;
  status?: string;
  field_id?: number | null;
  crop_type: string;
  inference_mode: 'trained_model' | 'demo_mode';
  is_demo_output: boolean;
  pest_key: string;
  pest_name: string;
  confidence_score: number;
  certainty_status: string;
  affected_crops: string[];
  visible_symptoms: string[];
  potential_damage: string;
  prevention_methods: string[];
  ipm_recommendations: string[];
  image_url: string;
  notes: string;
  source_reference?: string;
  created_at: string;
}

export interface WeatherObservation {
  id: number;
  field_id?: number | null;
  source: 'open_meteo_api' | 'manual' | 'esp32_iot';
  temperature_c: number;
  humidity_pct: number;
  rainfall_mm: number;
  wind_kmh: number;
  soil_moisture_pct?: number | null;
  pm25_ugm3?: number | null;
  smoke_observed: boolean;
  notes: string;
  observed_at: string;
}

export interface RiskAssessmentItem {
  id: number;
  field_id: number;
  field_name: string;
  crop_type: string;
  risk_level: 'Normal' | 'Low Risk' | 'Moderate Risk' | 'High Risk' | 'Critical Risk';
  risk_score: number;
  is_estimated_risk: boolean;
  contributing_factors: Array<{ key: string; impact: number; detail: string }>;
  explanation: string;
  preventive_actions: string[];
  reinspection_days: number;
  suggested_reinspection_date: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  category: string;
  title_text: string;
  message_text: string;
  link_path: string;
  is_read: boolean;
  created_at: string;
}

export interface ReminderItem {
  id: number;
  field_id?: number | null;
  title: string;
  scheduled_for: string;
  notes: string;
  is_completed: boolean;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  language: LanguageCode;
  message: string;
  provider?: string;
  created_at?: string;
}
