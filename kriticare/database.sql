-- KritiCare schema. Import in phpMyAdmin (XAMPP).
CREATE DATABASE IF NOT EXISTS kriticare;
USE kriticare;
CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL, role ENUM('admin','doctor','nurse','lab','pharmacist','billing') NOT NULL);
CREATE TABLE patients(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, unit ENUM('ICU','NICU') NOT NULL,
  age VARCHAR(30), weight_kg DECIMAL(6,3) NOT NULL, gender VARCHAR(10), diagnosis TEXT,
  status ENUM('admitted','discharged') DEFAULT 'admitted', created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE vitals(id INT AUTO_INCREMENT PRIMARY KEY, patient_id INT NOT NULL, heart_rate INT, systolic INT, diastolic INT,
  temperature DECIMAL(4,1), resp_rate INT, spo2 INT, on_oxygen VARCHAR(3), alert_state VARCHAR(10),
  score INT, risk VARCHAR(10), created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(patient_id) REFERENCES patients(id));
CREATE TABLE fluids(id INT AUTO_INCREMENT PRIMARY KEY, patient_id INT NOT NULL, type ENUM('intake','output'),
  amount_ml INT, note VARCHAR(200), created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(patient_id) REFERENCES patients(id));
CREATE TABLE drugs(id INT AUTO_INCREMENT PRIMARY KEY, barcode VARCHAR(50) UNIQUE, name VARCHAR(100));
CREATE TABLE medicines(id INT AUTO_INCREMENT PRIMARY KEY, patient_id INT NOT NULL, drug VARCHAR(100), dose_per_kg DECIMAL(10,3),
  dose_mg DECIMAL(10,3), frequency VARCHAR(50), status ENUM('ordered','verified','given') DEFAULT 'ordered',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(patient_id) REFERENCES patients(id));
CREATE TABLE labs(id INT AUTO_INCREMENT PRIMARY KEY, patient_id INT NOT NULL, test_name VARCHAR(100), result VARCHAR(200),
  critical VARCHAR(3), created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(patient_id) REFERENCES patients(id));
-- Beds and equipment share one table
CREATE TABLE assets(id INT AUTO_INCREMENT PRIMARY KEY, code VARCHAR(30) UNIQUE, name VARCHAR(100),
  type ENUM('bed','equipment'), unit ENUM('ICU','NICU'), rate DECIMAL(10,2) NOT NULL,
  status ENUM('available','in_use','maintenance') DEFAULT 'available', patient_id INT NULL);
-- Usage time, used for billing. rate is per day (bed) or per hour (equipment)
CREATE TABLE asset_usage(id INT AUTO_INCREMENT PRIMARY KEY, asset_id INT, patient_id INT, started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME NULL, FOREIGN KEY(asset_id) REFERENCES assets(id), FOREIGN KEY(patient_id) REFERENCES patients(id));
CREATE TABLE services(id INT AUTO_INCREMENT PRIMARY KEY, patient_id INT NOT NULL, description VARCHAR(150), amount DECIMAL(10,2),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(patient_id) REFERENCES patients(id));
CREATE TABLE bills(id INT AUTO_INCREMENT PRIMARY KEY, patient_id INT NOT NULL, total DECIMAL(12,2), details TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(patient_id) REFERENCES patients(id));
