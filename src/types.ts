export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface PrescriptionData {
  patientName?: string;
  patientAge?: string;
  patientHistory?: string;
  phoneNumber?: string;
  aadhaarNumber?: string;
  doctorName?: string;
  doctorRegNo?: string;
  kmcNo?: string;
  date?: string;
  medications: Medication[];
  labTests?: string[];
  isHandwritten: boolean;
}

export interface InteractionAlert {
  type: 'drug-drug' | 'drug-allergy' | 'irrational-antibiotic' | 'dosage-warning' | 'date-warning';
  severity: 'high' | 'medium' | 'low';
  message: string;
  description: string;
}

export interface TamperDetection {
  isAuthentic: boolean;
  confidence: number;
  flags: string[];
  notes: string;
}

export interface ValidationResponse {
  prescription: PrescriptionData;
  alerts: InteractionAlert[];
  tamperStatus: TamperDetection;
  rawOcrText: string;
}

export interface HistoryEntry {
  id: string;
  date: string;
  patient: string;
  status: string;
  data?: ValidationResponse;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

// Privacy masking types
export interface MaskingMap {
  names: Record<string, string>;
  phones: Record<string, string>;
  ids: Record<string, string>;
}
