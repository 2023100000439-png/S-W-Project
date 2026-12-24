// Edit this file to add a screen or field. 'name:type' or 'name:a|b' (dropdown)
export const pages = {
  dashboard: { title: 'Dashboard', roles: 'admin doctor nurse lab pharmacist billing' },
  patients: { title: 'Patients', roles: 'admin doctor nurse lab pharmacist billing', add: 'admin doctor nurse',
    fields: ['name', 'unit:ICU|NICU', 'age', 'weight_kg:number', 'gender:female|male', 'diagnosis'] },
  vitals: { title: 'Vital signs', roles: 'doctor nurse', add: 'nurse', patient: true,
    fields: ['heart_rate:number', 'systolic:number', 'diastolic:number', 'temperature:number', 'resp_rate:number', 'spo2:number', 'on_oxygen:no|yes', 'alert_state:alert|not alert'] },
  fluids: { title: 'Fluids', roles: 'doctor nurse', add: 'nurse', patient: true, fields: ['type:intake|output', 'amount_ml:number', 'note'] },
  medicines: { title: 'Medicines', roles: 'doctor nurse pharmacist', add: 'doctor', patient: true, fields: ['drug', 'dose_per_kg:number', 'frequency'] },
  drugs: { title: 'Drug barcodes', roles: 'pharmacist', add: 'pharmacist', fields: ['barcode', 'name'] },
  labs: { title: 'Lab reports', roles: 'doctor nurse lab', add: 'lab', patient: true, fields: ['test_name', 'result', 'critical:no|yes'] },
  assets: { title: 'Beds and equipment', roles: 'admin doctor nurse billing', add: 'admin',
    fields: ['code', 'name', 'type:bed|equipment', 'unit:ICU|NICU', 'rate:number'] },
  handover: { title: 'Shift handover', roles: 'doctor nurse', patient: true },
  services: { title: 'Service and oxygen charges', roles: 'billing nurse', add: 'billing nurse', patient: true, fields: ['description', 'amount:number'] },
  bills: { title: 'Bills', roles: 'billing admin', patient: true },
  users: { title: 'User accounts', roles: 'admin', add: 'admin',
    fields: ['name', 'email:email', 'password:password', 'role:doctor|nurse|lab|pharmacist|billing|admin'] }
};
