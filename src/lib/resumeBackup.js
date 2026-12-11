const BACKUP_VERSION = 1;
export function createResumeBackup(resumes) {
  return { format: 'cv-studio-backup', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), resumes };
}
export function parseResumeBackup(value, validate) {
  if (!value || value.format !== 'cv-studio-backup' || value.version !== BACKUP_VERSION || !Array.isArray(value.resumes)) throw new Error('El archivo no es una copia de seguridad de CV Studio válida.');
  if (!value.resumes.every(validate)) throw new Error('La copia contiene un CV con una estructura no válida.');
  return value.resumes;
}
