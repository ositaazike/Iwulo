export interface EducationExam {
  id: string;
  name: string;
  serviceId: string;
  description: string;
}

export const EDUCATION_EXAMS: EducationExam[] = [
  {
    id: "waec",
    name: "WAEC Result Checker",
    serviceId: "waec",
    description: "Result checker scratch PIN",
  },
  {
    id: "waec-registration",
    name: "WAEC Registration",
    serviceId: "waec-registration",
    description: "WASSCE registration PIN",
  },
  {
    id: "jamb",
    name: "JAMB e-PIN",
    serviceId: "jamb",
    description: "UTME & Direct Entry PIN",
  },
];

export function getEducationExamById(id: string): EducationExam | undefined {
  return EDUCATION_EXAMS.find((e) => e.id === id);
}

export function isJambExam(examId: string | undefined): boolean {
  return examId === "jamb";
}
