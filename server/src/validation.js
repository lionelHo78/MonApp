import { badRequest } from "./errors.js";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function text(value, field, { min = 1, max = 200 } = {}) {
  if (typeof value !== "string") {
    throw badRequest(`Le champ « ${field} » est obligatoire.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw badRequest(
      min <= 1
        ? `Le champ « ${field} » est obligatoire.`
        : `Le champ « ${field} » doit contenir au moins ${min} caractères.`,
    );
  }
  if (trimmed.length > max) {
    throw badRequest(
      `Le champ « ${field} » ne doit pas dépasser ${max} caractères.`,
    );
  }
  return trimmed;
}

export function optionalText(value, field, { max = 200 } = {}) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw badRequest(`Le champ « ${field} » est invalide.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw badRequest(
      `Le champ « ${field} » ne doit pas dépasser ${max} caractères.`,
    );
  }
  return trimmed;
}

export function email(value, field = "e-mail") {
  const normalized = text(value, field, { max: 254 }).toLowerCase();
  if (!EMAIL_PATTERN.test(normalized)) {
    throw badRequest(`L'adresse ${field} est invalide.`);
  }
  return normalized;
}

export function password(value) {
  if (typeof value !== "string" || value.length < 8) {
    throw badRequest(
      "Le mot de passe doit contenir au moins 8 caractères.",
    );
  }
  if (value.length > 200) {
    throw badRequest("Le mot de passe est trop long.");
  }
  return value;
}

export function boolean(value, field) {
  if (typeof value !== "boolean") {
    throw badRequest(`Le champ « ${field} » doit être un booléen.`);
  }
  return value;
}

export function role(value, allowed = ["admin", "member"]) {
  if (!allowed.includes(value)) {
    throw badRequest("Rôle invalide.");
  }
  return value;
}
