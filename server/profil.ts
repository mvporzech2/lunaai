import { z } from "zod";
import { GENDERS, RELATIONSHIPS, type Gender, type Relationship } from "../shared/types.ts";

export const MIN_AGE = 13;
export const profileFields = {
  name: z.string().trim().min(1, "Podaj imię.").max(40),
  gender: z.enum(Object.keys(GENDERS) as Gender[], "Wybierz płeć."),
  height: z.number("Podaj wzrost.").int().min(80, "Sprawdź wzrost.").max(250, "Sprawdź wzrost."),
  relationship: z.enum(Object.keys(RELATIONSHIPS) as Relationship[], "Wybierz status związku."),
};
export const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Sprawdź dane.";
