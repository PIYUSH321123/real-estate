export interface ClinicalData {
    primaryComplaint: string
    painScore: number
    painDuration: string // e.g. "1–6 months", "< 1 week", etc.
    painType: "Dull Ache" | "Sharp" | "Burning" | "Throbbing"
    diagnosis: string
    icdCode: string
    clinicalNotes: string
    rom: string
    strength: string
    specialTests: string
    therapyType: string
    expectedRecovery: string
    frequency: string
    goals: string
    phases: { name: string; duration: string }[]
    exercises: {
        id: number
        exerciseName: string
        sets: number
        repsOrDuration: string
        frequency: string
        instructions: string
        videoUrl?: string
    }[]
}

export const getPatientClinicalData = (_patientIdOrName: string): ClinicalData => ({
    primaryComplaint: "",
    painScore: 0,
    painDuration: "",
    painType: "Dull Ache",
    diagnosis: "",
    icdCode: "",
    clinicalNotes: "",
    rom: "",
    strength: "",
    specialTests: "",
    therapyType: "",
    expectedRecovery: "",
    frequency: "",
    goals: "",
    phases: [],
    exercises: [],
})
