import db from "@/lib/db";
import type { Prisma } from "@/generated/prisma/index";

/**
 * Maps DB Patient record to Frontend format (explicitly omits password hash).
 */
export function mapDbPatientToFrontend(dbPatient: {
  id: string;
  name: string;
  dob: Date | string;
  gender: string;
  bloodGroup: string | null;
  mobile: string;
  altMobile: string | null;
  email: string | null;
  occupation: string | null;
  address: string | null;
  height: number;
  weight: number;
  bmi: string | null;
  bp: string | null;
  condition: string | null;
  assignedTherapistId: string | null;
  sessionsAttended: number;
  sessionsTotal: number;
  lastVisit: Date | null;
  balance: number;
  status: string;
  createdAt: Date;
  medicalHistory: unknown;
  emergencyContact: unknown;
  documents: unknown;
  timeline: unknown;
  invoices: unknown;
}) {
  return {
    id: dbPatient.id,
    name: dbPatient.name,
    dob: dbPatient.dob instanceof Date ? dbPatient.dob.toISOString().split("T")[0] : dbPatient.dob,
    gender: dbPatient.gender,
    blood_group: dbPatient.bloodGroup || "",
    mobile: dbPatient.mobile,
    alt_mobile: dbPatient.altMobile || "",
    email: dbPatient.email || "",
    occupation: dbPatient.occupation || "",
    address: dbPatient.address || "",
    height: dbPatient.height,
    weight: dbPatient.weight,
    bmi: dbPatient.bmi || "",
    bp: dbPatient.bp || "",
    condition: dbPatient.condition || "",
    assigned_therapist_id: dbPatient.assignedTherapistId || "",
    sessions_attended: dbPatient.sessionsAttended,
    sessions_total: dbPatient.sessionsTotal,
    last_visit: dbPatient.lastVisit ? dbPatient.lastVisit.toISOString().split("T")[0] : "Just Joined",
    balance: dbPatient.balance,
    status: dbPatient.status,
    created_at: dbPatient.createdAt.toISOString(),
    medical_history: dbPatient.medicalHistory || {
      conditions: "",
      surgeries: "",
      allergies: "",
      medications: "",
    },
    emergency_contact: dbPatient.emergencyContact || { name: "", relation: "", phone: "" },
    documents: dbPatient.documents || [],
    timeline: dbPatient.timeline || [],
    invoices: dbPatient.invoices || [],
  };
}

const PATIENT_SAFE_SELECT = {
  id: true,
  name: true,
  dob: true,
  gender: true,
  bloodGroup: true,
  mobile: true,
  altMobile: true,
  email: true,
  occupation: true,
  address: true,
  height: true,
  weight: true,
  bmi: true,
  bp: true,
  condition: true,
  assignedTherapistId: true,
  sessionsAttended: true,
  sessionsTotal: true,
  lastVisit: true,
  balance: true,
  status: true,
  createdAt: true,
  medicalHistory: true,
  emergencyContact: true,
  documents: true,
  timeline: true,
  invoices: true,
} as const;

/**
 * Retrieves all patients strictly scoped to `companyId`.
 */
export async function getPatientsByCompanyId(companyId: string) {
  const dbPatients = await db.patient.findMany({
    where: { companyId },
    select: PATIENT_SAFE_SELECT,
    orderBy: { createdAt: "desc" },
  });

  return dbPatients.map(mapDbPatientToFrontend);
}

/**
 * Creates a new patient record strictly scoped to `companyId`.
 */
export async function createPatientForCompany(companyId: string, body: Record<string, unknown>) {
  const {
    name,
    dob,
    gender,
    blood_group,
    mobile,
    alt_mobile,
    email,
    occupation,
    address,
    height,
    weight,
    bmi,
    bp,
    condition,
    assigned_therapist_id,
    sessions_total,
    balance,
    medical_history,
    emergency_contact,
    documents,
    timeline,
    invoices,
  } = body;

  if (!companyId || !name || !dob || !mobile) {
    const error = new Error("Missing required fields (name, dob, mobile).") as Error & {
      statusCode?: number;
    };
    error.statusCode = 400;
    throw error;
  }

  if (assigned_therapist_id) {
    const therapistExists = await db.user.findFirst({
      where: {
        id: String(assigned_therapist_id),
        companyId,
      },
      select: { id: true },
    });

    if (!therapistExists) {
      const error = new Error(
        "The selected therapist/staff member does not exist in this company."
      ) as Error & { statusCode?: number };
      error.statusCode = 400;
      throw error;
    }
  }

  const existingPatient = await db.patient.findFirst({
    where: {
      companyId,
      mobile: String(mobile),
    },
    select: { id: true },
  });

  if (existingPatient) {
    const error = new Error("A patient with this mobile number already exists.") as Error & {
      statusCode?: number;
    };
    error.statusCode = 400;
    throw error;
  }

  const customId = `P-${Math.floor(100000 + Math.random() * 900000)}`;

  const newPatient = await db.patient.create({
    data: {
      id: customId,
      companyId,
      name: String(name),
      dob: new Date(String(dob)),
      gender: typeof gender === "string" && gender ? gender : "Male",
      bloodGroup: typeof blood_group === "string" && blood_group ? blood_group : null,
      mobile: String(mobile),
      altMobile: alt_mobile ? String(alt_mobile) : null,
      email: email ? String(email) : null,
      occupation: occupation ? String(occupation) : null,
      address: address ? String(address) : null,
      height: Number(height) || 0,
      weight: Number(weight) || 0,
      bmi: bmi ? String(bmi) : null,
      bp: bp ? String(bp) : null,
      condition: condition ? String(condition) : null,
      assignedTherapistId: assigned_therapist_id ? String(assigned_therapist_id) : null,
      sessionsAttended: 0,
      sessionsTotal: Number.parseInt(String(sessions_total ?? "0"), 10) || 0,
      balance: Number(balance) || 0,
      status: "Active",
      medicalHistory: (medical_history ?? {}) as Prisma.InputJsonValue,
      emergencyContact: (emergency_contact ?? {}) as Prisma.InputJsonValue,
      documents: (documents ?? []) as Prisma.InputJsonValue,
      timeline: (timeline ?? []) as Prisma.InputJsonValue,
      invoices: (invoices ?? []) as Prisma.InputJsonValue,
    },
    select: PATIENT_SAFE_SELECT,
  });

  return mapDbPatientToFrontend(newPatient);
}

/**
 * Updates an existing patient record strictly scoped to `companyId`.
 */
export async function updatePatientForCompany(
  companyId: string,
  patientId: string,
  updatedFields: Record<string, unknown>
) {
  if (!patientId || !companyId) {
    const error = new Error("patientId is required.") as Error & { statusCode?: number };
    error.statusCode = 400;
    throw error;
  }

  const existing = await db.patient.findFirst({
    where: { id: patientId, companyId },
    select: { id: true },
  });

  if (!existing) {
    const error = new Error("Patient not found.") as Error & { statusCode?: number };
    error.statusCode = 404;
    throw error;
  }

  if (
    updatedFields.assigned_therapist_id !== undefined &&
    updatedFields.assigned_therapist_id !== null &&
    updatedFields.assigned_therapist_id !== ""
  ) {
    const therapistExists = await db.user.findFirst({
      where: {
        id: String(updatedFields.assigned_therapist_id),
        companyId,
      },
      select: { id: true },
    });

    if (!therapistExists) {
      const error = new Error(
        "The selected therapist/staff member does not exist in this company."
      ) as Error & { statusCode?: number };
      error.statusCode = 400;
      throw error;
    }
  }

  const dataToUpdate: Record<string, unknown> = {};
  if (updatedFields.name !== undefined) dataToUpdate.name = updatedFields.name;
  if (updatedFields.dob !== undefined) dataToUpdate.dob = new Date(String(updatedFields.dob));
  if (updatedFields.gender !== undefined) dataToUpdate.gender = updatedFields.gender;
  if (updatedFields.blood_group !== undefined) dataToUpdate.bloodGroup = updatedFields.blood_group;
  if (updatedFields.mobile !== undefined) dataToUpdate.mobile = updatedFields.mobile;
  if (updatedFields.alt_mobile !== undefined) dataToUpdate.altMobile = updatedFields.alt_mobile;
  if (updatedFields.email !== undefined) dataToUpdate.email = updatedFields.email;
  if (updatedFields.occupation !== undefined) dataToUpdate.occupation = updatedFields.occupation;
  if (updatedFields.address !== undefined) dataToUpdate.address = updatedFields.address;
  if (updatedFields.height !== undefined) dataToUpdate.height = Number(updatedFields.height) || 0;
  if (updatedFields.weight !== undefined) dataToUpdate.weight = Number(updatedFields.weight) || 0;
  if (updatedFields.bmi !== undefined) dataToUpdate.bmi = updatedFields.bmi;
  if (updatedFields.bp !== undefined) dataToUpdate.bp = updatedFields.bp;
  if (updatedFields.condition !== undefined) dataToUpdate.condition = updatedFields.condition;
  if (updatedFields.assigned_therapist_id !== undefined) {
    dataToUpdate.assignedTherapistId = updatedFields.assigned_therapist_id || null;
  }
  if (updatedFields.sessions_attended !== undefined) {
    dataToUpdate.sessionsAttended = Number.parseInt(String(updatedFields.sessions_attended), 10) || 0;
  }
  if (updatedFields.sessions_total !== undefined) {
    dataToUpdate.sessionsTotal = Number.parseInt(String(updatedFields.sessions_total), 10) || 0;
  }
  if (updatedFields.balance !== undefined) dataToUpdate.balance = Number(updatedFields.balance) || 0;
  if (updatedFields.status !== undefined) dataToUpdate.status = updatedFields.status;
  if (updatedFields.medical_history !== undefined) {
    dataToUpdate.medicalHistory = updatedFields.medical_history;
  }
  if (updatedFields.emergency_contact !== undefined) {
    dataToUpdate.emergencyContact = updatedFields.emergency_contact;
  }
  if (updatedFields.documents !== undefined) dataToUpdate.documents = updatedFields.documents;
  if (updatedFields.timeline !== undefined) dataToUpdate.timeline = updatedFields.timeline;
  if (updatedFields.invoices !== undefined) dataToUpdate.invoices = updatedFields.invoices;

  const updatedResult = await db.patient.updateMany({
    where: {
      id: patientId,
      companyId,
    },
    data: dataToUpdate,
  });

  if (updatedResult.count === 0) {
    const error = new Error("Patient not found.") as Error & { statusCode?: number };
    error.statusCode = 404;
    throw error;
  }

  const updatedPatient = await db.patient.findFirst({
    where: { id: patientId, companyId },
    select: PATIENT_SAFE_SELECT,
  });

  return mapDbPatientToFrontend(updatedPatient!);
}
