-- ============================================================
-- MedTrack – Complete Database Schema
-- Run: mysql -u root -p < database.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS medtrack CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE medtrack;

-- ── Users ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                      INT AUTO_INCREMENT PRIMARY KEY,
  first_name              VARCHAR(100) NOT NULL,
  last_name               VARCHAR(100) NOT NULL,
  email                   VARCHAR(255) NOT NULL UNIQUE,
  phone                   VARCHAR(25)  NOT NULL,
  age                     INT NOT NULL,
  role                    ENUM('Patient','Caregiver / Family','Doctor','Pharmacist') NOT NULL,
  password_hash           VARCHAR(255) NOT NULL,
  blood_group             VARCHAR(5)   DEFAULT NULL,
  address                 TEXT         DEFAULT NULL,
  emergency_contact_name  VARCHAR(150) DEFAULT NULL,
  emergency_contact_phone VARCHAR(25)  DEFAULT NULL,
  created_at              TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at              TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ── Medications ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS medications (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT          NOT NULL,
  name        VARCHAR(200) NOT NULL,
  dosage      VARCHAR(100) NOT NULL,
  frequency   VARCHAR(100) NOT NULL,
  time_of_day VARCHAR(150) NOT NULL,
  with_food   BOOLEAN      DEFAULT FALSE,
  start_date  DATE         NOT NULL,
  end_date    DATE         DEFAULT NULL,
  notes       TEXT         DEFAULT NULL,
  is_active   BOOLEAN      DEFAULT TRUE,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Medication Logs ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS medication_logs (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  medication_id INT NOT NULL,
  user_id       INT NOT NULL,
  status        ENUM('taken','missed','skipped') DEFAULT 'taken',
  taken_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes         TEXT DEFAULT NULL,
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE CASCADE
);

-- ── Reminders ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reminders (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT          NOT NULL,
  medication_id INT          DEFAULT NULL,
  title         VARCHAR(200) NOT NULL,
  remind_at     TIME         NOT NULL,
  days_of_week  VARCHAR(50)  DEFAULT '1,2,3,4,5,6,7',  -- comma-sep 1=Mon…7=Sun
  is_active     BOOLEAN      DEFAULT TRUE,
  created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE CASCADE,
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE SET NULL
);

-- ── Prescriptions ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS prescriptions (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT          NOT NULL,
  doctor_name  VARCHAR(200) DEFAULT NULL,
  issued_date  DATE         NOT NULL,
  notes        TEXT         DEFAULT NULL,
  file_name    VARCHAR(300) DEFAULT NULL,
  created_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Drug Interactions (reference table) ───────────────────
CREATE TABLE IF NOT EXISTS drug_interactions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  drug_a      VARCHAR(200) NOT NULL,
  drug_b      VARCHAR(200) NOT NULL,
  severity    ENUM('mild','moderate','severe') NOT NULL,
  description TEXT NOT NULL
);

-- Seed common interactions
INSERT IGNORE INTO drug_interactions (drug_a, drug_b, severity, description) VALUES
('Warfarin',   'Aspirin',      'moderate', 'Increased bleeding risk. Monitor INR closely and watch for signs of bleeding.'),
('Metformin',  'Alcohol',      'moderate', 'Risk of lactic acidosis. Avoid heavy alcohol use while on Metformin.'),
('Amlodipine', 'Simvastatin',  'moderate', 'Amlodipine may increase Simvastatin levels, raising muscle damage risk.'),
('Aspirin',    'Ibuprofen',    'moderate', 'Concurrent use may reduce the cardioprotective effect of Aspirin.'),
('Metformin',  'Contrast dye', 'severe',   'Stop Metformin before iodinated contrast procedures – risk of acute kidney injury.'),
('Warfarin',   'Ibuprofen',    'severe',   'Significant increase in bleeding risk. Avoid combination.'),
('Lisinopril', 'Potassium',    'moderate', 'ACE inhibitors raise potassium; supplements may cause hyperkalemia.'),
('Atorvastatin','Clarithromycin','severe', 'Clarithromycin inhibits statin metabolism – risk of myopathy/rhabdomyolysis.');

-- ── Emergency Requests ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS emergency_requests (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT     DEFAULT NULL,
  request_type ENUM('ambulance','doctor','general') DEFAULT 'ambulance',
  location_lat DECIMAL(10,8) DEFAULT NULL,
  location_lng DECIMAL(11,8) DEFAULT NULL,
  address      TEXT    DEFAULT NULL,
  status       ENUM('pending','dispatched','resolved') DEFAULT 'pending',
  hospital_name VARCHAR(200) DEFAULT NULL,
  notes        TEXT    DEFAULT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- ── Sessions ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sessions (
  id         VARCHAR(128) PRIMARY KEY,
  user_id    INT          NOT NULL,
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP    NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
